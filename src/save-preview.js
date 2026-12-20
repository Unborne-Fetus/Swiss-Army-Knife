'use strict';

const path = require('node:path');
const {Worker} = require('node:worker_threads');
const {listSaves} = require('./saves');

function parseInWorker(file, {timeout = 25000} = {}) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'save-preview-worker.js'), {
      workerData: file, resourceLimits: {maxOldGenerationSizeMb: 512}
    });
    const timer = setTimeout(() => {
      reject(new Error('Reading this save took too long. Try an earlier or smaller save.'));
      void worker.terminate();
    }, timeout);
    const finish = callback => value => { clearTimeout(timer); callback(value); };
    worker.once('message', finish(payload => payload.error ? reject(new Error(payload.error)) : resolve(payload.snapshot)));
    worker.once('error', finish(reject));
    worker.once('exit', finish(() => reject(new Error('The save reader stopped before finishing. Try another save.'))));
  });
}

class SavePreview {
  constructor({list = listSaves, load = parseInWorker, now = Date.now} = {}) {
    Object.assign(this, {list, load, now, pending: null, saved: null});
  }
  latest() {
    if (!this.pending) this.pending = this.readLatest().finally(() => { this.pending = null; });
    return this.pending;
  }
  async readLatest() {
    const files = (await this.list()).slice(0, 4);
    if (!files.length) return {status:'no-saves'};
    let error;
    for (const file of files) {
      if (this.now() - Date.parse(file.modifiedAt) < 1500) continue;
      const key = JSON.stringify([file.path, file.modifiedAt, file.bytes]);
      try {
        const snapshot = this.saved?.key === key ? this.saved.snapshot : await this.load(file.path);
        this.saved = {key, snapshot};
        return {status:'ready', snapshot, older: file !== files[0]};
      } catch (cause) { error ||= cause; }
    }
    return error ? {status:'unreadable', message:error.message} : {status:'saving'};
  }
}

module.exports = {SavePreview, parseInWorker};
