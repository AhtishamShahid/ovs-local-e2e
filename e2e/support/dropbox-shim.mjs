import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const MOCK = "http://mock-dropbox.odl.local:8090";
// A real, short, decodable H.264/AAC clip. Uploading real bytes (not stub bytes)
// is what lets fake-mediaconvert's ffmpeg actually transcode to playable HLS/MP4,
// so the pipeline reaches COMPLETE and Video.js can decode the result.
const CLIP_PATH = fileURLToPath(new URL("./sample-clip.mp4", import.meta.url));
const CLIP_B64 = readFileSync(CLIP_PATH).toString("base64");

// Injects window.Dropbox BEFORE app JS runs. choose() uploads the real clip to
// mock-dropbox and invokes success() with the chooser payload shape the OVS
// upload handler expects.
// opts.corrupt=true uploads non-decodable bytes instead of the real clip, so
// fake-mediaconvert's ffmpeg fails and the video ends in ERROR state (row 34).
export async function installDropboxShim(page, { fileName = "e2e-clip.mp4", corrupt = false } = {}) {
  // Block the real Dropbox SDK so it can't overwrite our window.Dropbox shim
  // (react-dropbox-chooser loads dropins.js, which otherwise replaces choose()).
  await page.route(/dropbox\.com\/static\/api\/2\/dropins\.js/, (route) => route.abort());
  await page.addInitScript(
    ({ mock, fileName, b64, corrupt }) => {
      window.Dropbox = {
        isBrowserSupported: () => true,
        choose: async (opts) => {
          let bytes;
          if (corrupt) {
            bytes = new Uint8Array([1, 2, 3, 4, 5]); // not valid video -> transcode ERROR
          } else {
            const bin = atob(b64);
            bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          }
          const file = new File([bytes], fileName, { type: "video/mp4" });
          const fd = new FormData();
          fd.append("file", file);
          const res = await (await fetch(`${mock}/upload`, { method: "POST", body: fd })).json();
          opts.success([
            {
              link: res.link,
              name: res.name,
              bytes: bytes.length,
              icon: "https://www.dropbox.com/static/images/icon.png",
              thumbnailLink: "https://www.dropbox.com/static/images/thumb.png",
              isDir: false,
            },
          ]);
        },
      };
    },
    { mock: MOCK, fileName, b64: CLIP_B64, corrupt }
  );
}
