'use strict';

const http = require('http');
const { TredyeFlowService } = require('./service/flow-service');
const { ZerodhaMcpClient } = require('./zerodha/mcp-client');
const {
  buildOrderBlockRealData,
  compareOrderBlockCandidates,
  computeSetupScore,
} = require('./engine/orderblock-ranking');

function startHealthServer(port) {
  const healthPort = Number(port || 10000);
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
  const renderPort = Number(process.env.PORT || 10000);
  const healthServer = startHealthServer(renderPort);

  if (!process.env.APP_PORT) {
    process.env.PORT = '4600';
  }

  const service = new TredyeFlowService({
    demo: args.has('--demo'),
    dryRun: args.has('--dry-run'),
  });
  service.start().catch(err => {
    console.error('Fatal error starting Tredye Flow Alerts:', err);
    if (err && err.code !== 'EADDRINUSE') {
      process.exit(1);
    }
  });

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
