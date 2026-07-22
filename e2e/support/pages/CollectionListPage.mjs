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
    return this.page.getByRole("link", { name: title, exact: false });
  }
  async openCollection(title) {
    await this.collectionLink(title).first().click();
  }
}
