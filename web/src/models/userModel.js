export class User {
  constructor({ id, name, email, passwordHash, role, status, createdAt, lastLogin, requirePasswordChange, token, wearablePairingCode }) {
    this.id = id;
    this.name = name;
    this.email = email;
    this.passwordHash = passwordHash;
    this.role = role;
    this.status = status || 'enabled';
    this.createdAt = createdAt || null;
    this.lastLogin = lastLogin || null;
    this.requirePasswordChange = requirePasswordChange || false;
    this.token = token || null;
    this.wearablePairingCode = wearablePairingCode || null;
  }
}
