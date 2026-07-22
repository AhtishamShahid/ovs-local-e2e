import { test } from "../support/fixtures/playableVideo.mjs";
import { ROLES } from "../support/roles.mjs";

test.use({ storageState: ROLES.superuser.storageState });

// row42: multi-angle playback requires a `multiangle` Video with multiple camera VideoFiles;
// seeding one is a controller/live task (harness feasibility unassessed here).
test.fixme(
  "row42: camera-box selector switches the active angle",
  async () => {},
);

// row43: annotations require SETTINGS.FEATURES.VIDEOJS_ANNOTATIONS enabled on the web
// service — a harness env/config change and live verification, not something this spec
// can assert without that flag being turned on and confirmed.
test.fixme(
  "row43: annotation markers render on the timeline",
  async () => {},
);
