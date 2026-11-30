export class Product {
  constructor({ id, title, description, category, price, vendorPrice, stock, badge, image }) {
    this.id = id;
    this.title = title;
    this.description = description;
    this.category = category;
    this.price = price;
    this.vendorPrice = vendorPrice;
    this.stock = stock;
    this.badge = badge;
    this.image = image;
  }
}
