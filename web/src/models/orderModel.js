export class Order {
  constructor({ id, productId, title, quantity, amount, method, date }) {
    this.id = id;
    this.productId = productId;
    this.title = title;
    this.quantity = quantity;
    this.amount = amount;
    this.method = method;
    this.date = date;
  }
}
