const assert = require("assert");
const { previewHash, previewAlias, previewTag, isPreviewId } = require("../deploy/previewId");

const getVarsPath = require.resolve("../deploy/getVars");

const envKeys = [
	"REPO_NAME",
	"BRANCH_NAME",
	"CIRCLE_PR_NUMBER",
	"PR_NUMBER",
	"LEGACY_ENV",
	"HELM_TIMEOUT",
	"PREVIEW_REMOTE",
	"CIRCLE_PROJECT_USERNAME",
	"CI_PROJECT_ROOT_NAMESPACE"
];

function load(overrides) {
	const previous = {};
	for (const key of envKeys) {
		previous[key] = process.env[key];
		if (overrides[key] === undefined) {
			delete process.env[key];
		} else {
			process.env[key] = overrides[key];
		}
	}

	delete require.cache[getVarsPath];
	try {
		return require(getVarsPath)();
	} finally {
		delete require.cache[getVarsPath];
		for (const key of envKeys) {
			if (previous[key] === undefined) {
				delete process.env[key];
			} else {
				process.env[key] = previous[key];
			}
		}
	}
}

function deploy(branch, extra) {
	return load(Object.assign({ REPO_NAME : "apex", BRANCH_NAME : branch }, extra));
}

describe("deploy/previewId", function() {
	it("matches the golden vector from Confluence", function() {
		assert.strictEqual(previewHash("simpleviewinc", "preview/dev/client-scaling"), "04d8b798");
		assert.strictEqual(previewAlias("apex", "04d8b798"), "apex-a-04d8b798");
		assert.strictEqual(previewTag("dev", "04d8b798"), "pdev-04d8b798");
		assert.strictEqual(isPreviewId("04d8b798"), true);
		assert.strictEqual(isPreviewId("client-scaling"), false);
	});

	it("does not hash an array the same way as the keyed object", function() {
		const crypto = require("crypto");
		const arrayHash = crypto.createHash("md5")
			.update(JSON.stringify(["simpleviewinc", "preview/dev/client-scaling"]))
			.digest("hex")
			.slice(0, 8);
		assert.strictEqual(arrayHash, "342269a1");
		assert.notStrictEqual(arrayHash, previewHash("simpleviewinc", "preview/dev/client-scaling"));
	});
});

describe("deploy/getVars", function() {
	describe("existing branches stay on their own release", function() {
		const expected = {
			develop : "dev",
			qa : "qa",
			staging : "staging",
			master : "live"
		};

		for (const [branch, envName] of Object.entries(expected)) {
			it(branch, function() {
				const vars = deploy(branch);
				assert.strictEqual(vars.env, envName);
				assert.strictEqual(vars.isPreview, false);
				assert.strictEqual(vars.aliasName, "apex");
				assert.strictEqual(vars.aliasFlag, "");
				assert.strictEqual(vars.tagFlag, "");
				assert.strictEqual(vars.previewFlag, "");
				assert.strictEqual(vars.isPull, false);
			});
		}

		it("pull request", function() {
			const vars = deploy("preview/dev/client-scaling", { CIRCLE_PR_NUMBER : "42" });
			assert.strictEqual(vars.isPull, true);
			assert.strictEqual(vars.isPreview, false);
			assert.strictEqual(vars.env, "test");
			assert.strictEqual(vars.aliasFlag, "--alias apex-pull-42");
			assert.strictEqual(vars.tagFlag, "--tag pull-42");
			assert.strictEqual(vars.previewFlag, "");
		});

		it("unrelated branch", function() {
			const vars = deploy("feature/something");
			assert.strictEqual(vars.isPreview, false);
			assert.strictEqual(vars.env, undefined);
			assert.strictEqual(vars.aliasFlag, "");
			assert.strictEqual(vars.tagFlag, "");
			assert.strictEqual(vars.previewFlag, "");
		});

		it("pull request number without a CircleCI number", function() {
			const vars = deploy("develop", { PR_NUMBER : "7" });
			assert.strictEqual(vars.isPull, true);
			assert.strictEqual(vars.isPreview, false);
			assert.strictEqual(vars.env, "test");
			assert.strictEqual(vars.aliasFlag, "--alias apex-pull-7");
			assert.strictEqual(vars.tagFlag, "--tag pull-7");
			assert.strictEqual(vars.previewFlag, "");
		});

		it("keeps a numeric helm timeout in seconds", function() {
			const vars = deploy("develop", { HELM_TIMEOUT : "300" });
			assert.strictEqual(vars.helmTimeout, "300s");
			assert.strictEqual(vars.aliasFlag, "");
		});

		it("keeps a duration helm timeout unchanged", function() {
			const vars = deploy("qa", { HELM_TIMEOUT : "5m0s" });
			assert.strictEqual(vars.helmTimeout, "5m0s");
		});
	});

	describe("non-legacy branches stay on their own release", function() {
		const expected = {
			develop : "int",
			int : "int",
			qa : "qc",
			qc : "qc",
			staging : "stage",
			stage : "stage",
			master : "prod",
			prod : "prod"
		};

		for (const [branch, envName] of Object.entries(expected)) {
			it(branch, function() {
				const vars = deploy(branch, { LEGACY_ENV : "false" });
				assert.strictEqual(vars.env, envName);
				assert.strictEqual(vars.isPreview, false);
				assert.strictEqual(vars.aliasName, "apex");
				assert.strictEqual(vars.aliasFlag, "");
				assert.strictEqual(vars.tagFlag, "");
				assert.strictEqual(vars.previewFlag, "");
				assert.strictEqual(vars.isPull, false);
			});
		}
	});

	describe("preview branches", function() {
		const hash = "04d8b798";

		const expected = {
			"preview/dev/client-scaling" : { env : "dev", tag : `pdev-${hash}` },
			"preview/qa/client-scaling" : { env : "qa", tag : `pqa-${hash}` },
			"preview/staging/client-scaling" : { env : "staging", tag : `pstaging-${hash}` }
		};

		for (const [branch, want] of Object.entries(expected)) {
			it(branch, function() {
				const vars = deploy(branch);
				const branchHash = previewHash("simpleviewinc", branch);
				assert.strictEqual(vars.env, want.env);
				assert.strictEqual(vars.isPreview, true);
				assert.strictEqual(vars.isPull, false);
				assert.strictEqual(vars.previewBranchSlug, "client-scaling");
				assert.strictEqual(vars.previewSlug, branchHash);
				assert.strictEqual(vars.aliasName, `apex-a-${branchHash}`);
				assert.strictEqual(vars.aliasFlag, `--alias apex-a-${branchHash}`);
				assert.strictEqual(vars.tagFlag, `--tag ${want.tag.replace(hash, branchHash)}`);
				assert.strictEqual(
					vars.previewFlag,
					`--preview-slug ${branchHash} --preview-branch-slug client-scaling`
				);
			});
		}

		it("uses the golden hash for preview/dev/client-scaling", function() {
			const vars = deploy("preview/dev/client-scaling");
			assert.strictEqual(vars.previewSlug, "04d8b798");
			assert.strictEqual(vars.aliasFlag, "--alias apex-a-04d8b798");
			assert.strictEqual(vars.tagFlag, "--tag pdev-04d8b798");
			assert.strictEqual(
				vars.previewFlag,
				"--preview-slug 04d8b798 --preview-branch-slug client-scaling"
			);
		});

		it("rejects live", function() {
			const vars = deploy("preview/live/client-scaling");
			assert.strictEqual(vars.isPreview, false);
			assert.strictEqual(vars.aliasFlag, "");
			assert.strictEqual(vars.previewFlag, "");
		});

		it("rejects a slug that is not a helm name", function() {
			const vars = deploy("preview/dev/Bad_Slug");
			assert.strictEqual(vars.isPreview, false);
			assert.strictEqual(vars.aliasFlag, "");
			assert.strictEqual(vars.previewFlag, "");
		});

		it("accepts a long branch slug because the release name is fixed-length", function() {
			const branch = `preview/staging/${"a".repeat(45)}`;
			const vars = deploy(branch);
			const branchHash = previewHash("simpleviewinc", branch);
			assert.strictEqual(vars.isPreview, true);
			assert.strictEqual(vars.aliasName, `apex-a-${branchHash}`);
			assert.ok(vars.aliasName.length <= 53);
			assert.strictEqual(
				vars.previewFlag,
				`--preview-slug ${branchHash} --preview-branch-slug ${"a".repeat(45)}`
			);
		});

		it("uses the resolved env name when LEGACY_ENV is false", function() {
			const cases = {
				"preview/dev/client-scaling" : { env : "int", tagPrefix : "pint" },
				"preview/qa/client-scaling" : { env : "qc", tagPrefix : "pqc" },
				"preview/staging/client-scaling" : { env : "stage", tagPrefix : "pstage" }
			};
			for (const [branch, want] of Object.entries(cases)) {
				const vars = deploy(branch, { LEGACY_ENV : "false" });
				const branchHash = previewHash("simpleviewinc", branch);
				assert.strictEqual(vars.env, want.env, branch);
				assert.strictEqual(vars.isPreview, true, branch);
				assert.strictEqual(vars.aliasFlag, `--alias apex-a-${branchHash}`, branch);
				assert.strictEqual(vars.tagFlag, `--tag ${want.tagPrefix}-${branchHash}`, branch);
				assert.strictEqual(
					vars.previewFlag,
					`--preview-slug ${branchHash} --preview-branch-slug client-scaling`,
					branch
				);
			}
		});

		it("does not change the helm timeout", function() {
			const vars = deploy("preview/dev/client-scaling", { HELM_TIMEOUT : "300" });
			assert.strictEqual(vars.helmTimeout, "300s");
			assert.strictEqual(vars.tagFlag, "--tag pdev-04d8b798");
			assert.strictEqual(
				vars.previewFlag,
				"--preview-slug 04d8b798 --preview-branch-slug client-scaling"
			);
		});

		it("accepts non-legacy env names", function() {
			const expected = {
				"preview/int/client-scaling" : { env : "int", tagPrefix : "pint" },
				"preview/qc/client-scaling" : { env : "qc", tagPrefix : "pqc" },
				"preview/stage/client-scaling" : { env : "stage", tagPrefix : "pstage" }
			};
			for (const [branch, want] of Object.entries(expected)) {
				const vars = deploy(branch, { LEGACY_ENV : "false" });
				const branchHash = previewHash("simpleviewinc", branch);
				assert.strictEqual(vars.env, want.env, branch);
				assert.strictEqual(vars.aliasFlag, `--alias apex-a-${branchHash}`, branch);
				assert.strictEqual(vars.tagFlag, `--tag ${want.tagPrefix}-${branchHash}`, branch);
				assert.strictEqual(
					vars.previewFlag,
					`--preview-slug ${branchHash} --preview-branch-slug client-scaling`,
					branch
				);
			}
		});

		it("rejects non-legacy env names on a legacy pipeline", function() {
			assert.throws(
				() => deploy("preview/qc/client-scaling"),
				/does not map to a cluster/
			);
		});

		it("rejects prod", function() {
			const vars = deploy("preview/prod/client-scaling", { LEGACY_ENV : "false" });
			assert.strictEqual(vars.isPreview, false);
			assert.strictEqual(vars.aliasFlag, "");
			assert.strictEqual(vars.previewFlag, "");
		});

		it("uses CIRCLE_PROJECT_USERNAME as the hash remote", function() {
			const vars = deploy("preview/dev/client-scaling", { CIRCLE_PROJECT_USERNAME : "otherorg" });
			const branchHash = previewHash("otherorg", "preview/dev/client-scaling");
			assert.strictEqual(vars.previewSlug, branchHash);
			assert.strictEqual(vars.previewRemote, "otherorg");
			assert.strictEqual(vars.aliasFlag, `--alias apex-a-${branchHash}`);
		});

		it("prefers PREVIEW_REMOTE over CircleCI username", function() {
			const vars = deploy("preview/dev/client-scaling", {
				PREVIEW_REMOTE : "forced",
				CIRCLE_PROJECT_USERNAME : "otherorg"
			});
			const branchHash = previewHash("forced", "preview/dev/client-scaling");
			assert.strictEqual(vars.previewSlug, branchHash);
			assert.strictEqual(vars.previewRemote, "forced");
		});
	});
});
