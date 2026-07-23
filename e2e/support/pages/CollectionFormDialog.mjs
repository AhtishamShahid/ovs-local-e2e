export class CollectionFormDialog {
  constructor(page) {
    this.page = page;
    this.titleInput = page.locator("#collection-title");
    this.submitButton = page.getByRole("button", { name: "Create Collection" });
  }
  async fillTitle(title) {
    await this.titleInput.fill(title);
  }
  async submitCreate() {
    await this.submitButton.click();
  }
}
