Usage: sudo sv start [applicationName] [env]

Start an application from an application located in your /applications/ folder.

* If your application contains a 'values_[env].yaml' which corresponds with the env, it will add that file as a helm values file.
* The deployments have access to custom SV values to ease the building of deployments. See the [docs](https://github.com/simpleviewinc/sv-kubernetes/) for more info.
* Pass `--build` in order to also build all containers. The `--build` must come after the `env`, otherwise it will be interpretted as a helm argument.
* Pass `--alias` in order to override the deployment name.
* Pass `--preview-id <hash8>` to mark the release as a preview and set `sv.previewId`. The value is the 8-character hex preview id (`md5(JSON.stringify({ remote, branch })).slice(0, 8)`), not the branch slug. Optionally pass `--preview-branch-slug` for the human segment from `preview/<env>/<slug>` (app allowlists). Both must come before Helm arguments such as `--wait`. Without `--preview-id`, `sv.isPreview` is false. `--preview-slug` is a deprecated alias for `--preview-id` for one release.
* Pass `--alias-image` in order to override the Docker image name.
* Pass `--push` in order to push the built containers up to your designated docker registry, specified by `dockerBase` in `settings.yaml`.
* Pass `--build-arg` in order to pass build-args to the Dockerfile during the build process. Pass multiple times for multiple values.
* Pass `--build-context` in order to pass build-contexts to the Dockerfile during the build process. Pass multiple times for multiple values.
* If the chart sets `workloadIdentity.gcpServiceAccount`, `sv start` applies a Kubernetes ServiceAccount named from the account id before `helm upgrade`, and passes it to the chart as `sv.workloadIdentityServiceAccount`. The account is not deleted by `sv stop`. See the "Workload Identity service accounts" section of the readme.

`sv start` is a wrapper for `helm upgrade`, any additional arguments will be passed to `helm upgrade`. Visit [helm upgrade](https://docs.helm.sh/helm/#helm-upgrade) for details.

Example:
```
# start an application
sudo sv start test-application local
# start an application and build containers that have changes
sudo sv start test-application local --build
# start an application with an alias and build containers that have changes
sudo sv start test-application local --build --alias test-application-alias
# start an application with an image name alias and build containers that have changes
sudo sv start test-application local --build --alias-image test-application-alias-image
# start an application with an external context and build containers that have changes
sudo sv start test-application local --build --build-context extra_context=/path-to-context
# start an application but pass additional Helm arguments to help debug the config
sudo sv start test-application local --dry-run --debug
```
