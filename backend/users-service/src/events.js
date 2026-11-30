const EventEmitter = require('events');

class SSEEmitter extends EventEmitter {}

const emitter = new SSEEmitter();

module.exports = emitter;
