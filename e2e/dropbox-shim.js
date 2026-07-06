// Injected via page.addInitScript BEFORE any page script.
// react-dropbox-chooser only loads Dropbox's SDK when window.Dropbox is undefined
// (isDropboxReady() === !!window.Dropbox); by pre-defining it we divert the chooser
// to the local mock-dropbox instead of the real Dropbox dropins.js.
window.__mockDropboxUpload = async (file) => {
  const fd = new FormData();
  fd.append("file", file);
  const r = await fetch("http://mock-dropbox.odl.local:8090/upload", { method: "POST", body: fd });
  return r.json(); // { link, name }
};
window.Dropbox = {
  isBrowserSupported: () => true,
  choose: async (opts) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "video/*";
    input.onchange = async () => {
      const res = await window.__mockDropboxUpload(input.files[0]);
      // Match the Dropbox chooser file-object shape OVS's DropboxFileSerializer requires.
      opts.success([
        {
          link: res.link,
          name: res.name,
          bytes: input.files[0].size,
          icon: "https://www.dropbox.com/static/images/icon.png",
          thumbnailLink: "https://www.dropbox.com/static/images/thumb.png",
          isDir: false,
        },
      ]);
    };
    input.click();
  },
};
