export class CollectionListPage {
  constructor(page) {
    this.page = page;
    this.createButton = page.locator(".create-collection-button");
  }
  async goto() {
    await this.page.goto("/collections/");
  }
  async openCreateDialog() {
    await this.createButton.click();
  }
  collectionLink(title) {
    // Scope to the main content list; the left nav drawer renders the same
    // collection links with mdc-list-item but is off-screen/unclickable.
    return this.page
      .locator(".collection-list-content")
      .getByRole("link", { name: title, exact: false });
  }
  async openCollection(title) {
    await this.collectionLink(title).first().click();
  }
}
