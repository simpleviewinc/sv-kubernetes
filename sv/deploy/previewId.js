//@ts-check
const crypto = require("crypto");

/**
 * Shared preview id: first 8 hex chars of md5(JSON.stringify({ remote, branch })).
 * Key order is fixed so every product computes the same value.
 * @param {string} remote Repo owner (for example simpleviewinc).
 * @param {string} branch Full branch name (for example preview/dev/client-scaling).
 * @returns {string}
 */
function previewHash(remote, branch) {
	return crypto.createHash("md5").update(JSON.stringify({ remote, branch })).digest("hex").slice(0, 8);
}

/**
 * Alias / Helm release form used by every product: <prefix>-a-<hash8>.
 * @param {string} prefix Product or client prefix (for example apex).
 * @param {string} hash8
 * @returns {string}
 */
function previewAlias(prefix, hash8) {
	return `${prefix}-a-${hash8}`;
}

/**
 * Image tag for a preview release: p<env>-<hash8>.
 * @param {string} env Resolved cluster env (for example dev).
 * @param {string} hash8
 * @returns {string}
 */
function previewTag(env, hash8) {
	return `p${env}-${hash8}`;
}

const PREVIEW_ID_RE = /^[0-9a-f]{8}$/;

/**
 * @param {string} value
 * @returns {boolean}
 */
function isPreviewId(value) {
	return PREVIEW_ID_RE.test(value);
}

module.exports = {
	previewHash,
	previewAlias,
	previewTag,
	isPreviewId,
	PREVIEW_ID_RE
};
