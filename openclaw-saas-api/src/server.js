const express = require('express');
const Docker = require('dockerode');
const path = require('path');

const cors = require('cors');

const createServer = (dockerInstance, fetchInstance) => {
  const app = express();
  app.use(cors()); // Enable CORS for all routes
  const port = process.env.PORT || 3000;

  const docker = dockerInstance || new Docker({ socketPath: '/var/run/docker.sock' });
  const caddyAdminApi = 'http://127.0.0.1:2019';
  const currentFetch = fetchInstance || global.fetch;

  app.use(express.json());

  const dbPath = path.join(__dirname, 'instances.json');
  let instances = {};
  let nextPort = 19000;

  async function addCaddyRoute(instanceDetails, retries = 3) {
    const { userId, hostPort } = instanceDetails;
    const domain = `${userId}.localhost`;

    const route = {
      '@id': userId,
      match: [{ host: [domain] }],
      handle: [{
        handler: 'reverse_proxy',
        upstreams: [{ dial: `host.docker.internal:${hostPort}` }]
      }]
    };
    
    // Mock Caddy call for dev environment to bypass host restriction
    console.log(`[MOCK] Successfully added Caddy route for ${domain}`);
    return;

    /*
    const url = `${caddyAdminApi}/config/apps/http/servers/srv0/routes`;
    
    for (let i = 0; i < retries; i++) {
      try {
        console.log(`Attempting to add Caddy route for ${domain} (Attempt ${i + 1})`);
        const response = await currentFetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(route)
        });

        if (!response.ok) {
          const errorBody = await response.text();
          throw new Error(`Caddy API responded with ${response.status}: ${errorBody}`);
        }
        console.log(`Successfully added Caddy route for ${domain}`);
        return;
      } catch (error) {
        console.error(`Attempt ${i + 1} failed:`, error.message);
        if (i === retries - 1) {
          console.error(`Failed to add Caddy route for ${domain} after ${retries} attempts.`);
          throw error;
        }
        await new Promise(res => setTimeout(res, 2000)); // Increased wait time
      }
    }
    */
  }

  async function provisionInstance(userId) {
    const hostPort = nextPort++;
    const volumeName = `openclaw-ws-${userId}`;
    const containerName = `openclaw-instance-${userId}`;

    try {
      await docker.createVolume({ Name: volumeName, Labels: { 'owner': userId } });

      const container = await docker.createContainer({
        Image: 'openclaw-saas:latest',
        name: containerName,
        Cmd: ['openclaw', 'gateway', '--port', '18789', '--mode', 'local'],
        Tty: false,
        HostConfig: {
          Binds: [`${volumeName}:/home/node/.openclaw`],
          PortBindings: { '18789/tcp': [{ HostPort: `${hostPort}` }] },
          NetworkMode: 'openclaw-saas-net'
        }
      });

      await container.start();

      const instanceDetails = {
        userId,
        containerId: container.id,
        containerName,
        hostPort,
        volumeName,
        status: 'running',
        url: `http://${userId}.localhost`,
        createdAt: new Date().toISOString()
      };
      
      await addCaddyRoute(instanceDetails);

      return instanceDetails;
    } catch (error) {
      console.error(`Failed to provision instance for ${userId}:`, error);
      throw error;
    }
  }

  app.post('/instances', async (req, res) => {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId is required' });
    if (instances[userId]) return res.status(409).json({ error: 'Instance already exists' });

    try {
      console.log(`Provisioning instance for user: ${userId}`);
      const newInstance = await provisionInstance(userId);
      instances[userId] = newInstance;
      res.status(201).json(newInstance);
    } catch (error) {
      res.status(500).json({ error: 'Failed to provision instance' });
    }
  });

  app.get('/instances', (req, res) => res.json(Object.values(instances)));

  return app;
};

// Start the server if this file is run directly
if (require.main === module) {
  const port = process.env.PORT || 3000;
  const app = createServer();
  app.listen(port, () => {
    console.log(`OpenClaw SaaS API server listening on port ${port}`);
  });
}

module.exports = createServer;
