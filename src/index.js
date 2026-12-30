'use strict';

const http = require('http');
const { TredyeFlowService } = require('./service/flow-service');
const { ZerodhaMcpClient } = require('./zerodha/mcp-client');
const {
  buildOrderBlockRealData,
  compareOrderBlockCandidates,
  computeSetupScore,
} = require('./engine/orderblock-ranking');

function startHealthServer() {
  const healthPort = Number(process.env.PORT || 10000);
  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/health' || urlPath === '/') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'not found' }));
  });

  server.listen(healthPort, '0.0.0.0', () => {
    console.log(`Health server listening on 0.0.0.0:${healthPort}`);
  });

  server.on('error', err => {
    console.error('Health server error:', err.message);
  });

  return server;
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2));
  const healthServer = startHealthServer();

  const service = new TredyeFlowService({
    demo: args.has('--demo'),
    dryRun: args.has('--dry-run'),
  });
  service.start().catch(err => {
    console.error('Fatal error starting Tredye Flow Alerts:', err);
    process.exit(1);
  });

  // launchd restarts send SIGTERM: close the broker feeds properly first (a socket that is just
  // dropped can keep counting against the broker's connection limit), then exit within a second
  let stopping = false;
  for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => {
      if (stopping) return;
      stopping = true;
      try {
        service.stop();
      } catch (err) {
        console.error('Error during shutdown:', err.message);
      }
      try {
        healthServer.close();
      } catch {}
      setTimeout(() => {
        // last, with nothing able to run after it: a late tick or poll would crash on a closed database
        try {
          service.store.close();
        } catch {}
        process.exit(0);
      }, 1000);
    });
  }
}

module.exports = {
  TredyeFlowService,
  ZerodhaMcpClient,
  buildOrderBlockRealData,
  compareOrderBlockCandidates,
  computeSetupScore,
};
