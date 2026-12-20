'use strict';
const {parentPort, workerData} = require('node:worker_threads');
const {loadSaveSnapshot} = require('./saves');

loadSaveSnapshot(workerData).then(
  snapshot => parentPort.postMessage({snapshot}),
  error => parentPort.postMessage({error:error.message || String(error)})
);
