const MOCK = "http://mock-dropbox.odl.local:8090";

// Injects window.Dropbox BEFORE app JS runs. choose() uploads a generated
// file to mock-dropbox and invokes success() with the chooser payload shape
// the OVS upload handler expects.
export async function installDropboxShim(page, { fileName = "e2e-clip.mp4" } = {}) {
  // Block the real Dropbox SDK so it can't overwrite our window.Dropbox shim
  // (react-dropbox-chooser loads dropins.js, which otherwise replaces choose()).
  await page.route(/dropbox\.com\/static\/api\/2\/dropins\.js/, (route) => route.abort());
  await page.addInitScript(
    ({ mock, fileName }) => {
      window.Dropbox = {
        isBrowserSupported: () => true,
        choose: async (opts) => {
          const bytes = new Uint8Array([1, 2, 3, 4, 5]);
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
    { mock: MOCK, fileName }
  );
}
