const { expect } = require('chai');
const request = require('supertest');
const sinon = require('sinon');
const createServer = require('../src/server'); // Import the factory function
const Docker = require('dockerode');

describe('Integration Testing: API to Docker Interaction', () => {
    let app;
    let docker;
    let containerId;
    let volumeName;
    const testUserId = `integration-user-${Date.now()}`;
    const testContainerName = `openclaw-instance-${testUserId}`;
    const testVolumeName = `openclaw-ws-${testUserId}`;
    let fetchStub;

    before(async function() {
        this.timeout(20000);
        
        fetchStub = sinon.stub().resolves({
            ok: true,
            status: 200,
            text: sinon.stub().resolves('Caddy route added')
        });

        app = createServer(null, fetchStub); // Use real Docker, mocked Fetch
        docker = new Docker({ socketPath: '/var/run/docker.sock' });

        // Clean up any potential lingering artifacts from previous failed runs
        try {
            const container = docker.getContainer(testContainerName);
            const inspectData = await container.inspect().catch(() => null);
            if (inspectData) {
                if (inspectData.State.Running) {
                    await container.stop();
                }
                await container.remove();
            }
        } catch (err) {
            // Ignore if container doesn't exist
        }

        try {
            const volume = docker.getVolume(testVolumeName);
            const inspectData = await volume.inspect().catch(() => null);
            if (inspectData) {
                await volume.remove();
            }
        } catch (err) {
            // Ignore if volume doesn't exist
        }
    });

    after(async function() {
        this.timeout(20000);
        sinon.restore();
        // Clean up the created container and volume after tests
        if (containerId) {
            try {
                const container = docker.getContainer(containerId);
                const inspectData = await container.inspect().catch(() => null);
                if (inspectData) {
                    if (inspectData.State.Running) {
                        await container.stop();
                    }
                    await container.remove();
                }
            } catch (err) {
                console.error(`Error during container cleanup (${containerId}): ${err.message}`);
            }
        }
        if (volumeName) {
            try {
                const volume = docker.getVolume(volumeName);
                const inspectData = await volume.inspect().catch(() => null);
                if (inspectData) {
                    await volume.remove();
                }
            } catch (err) {
                console.error(`Error during volume cleanup (${volumeName}): ${err.message}`);
            }
        }
    });

    it('should successfully create and start a real OpenClaw container and volume', async function() {
        this.timeout(30000); // Increased timeout for Docker operations and image pull
        const response = await request(app)
            .post('/instances')
            .send({ userId: testUserId, image: 'openclaw-saas:latest' });

        expect(response.status).to.equal(201);
        expect(response.body).to.have.property('userId', testUserId);
        expect(response.body).to.have.property('containerId');
        expect(response.body).to.have.property('volumeName', testVolumeName);
        containerId = response.body.containerId;
        volumeName = response.body.volumeName;

        // Verify the container is actually running using Dockerode directly
        const container = docker.getContainer(containerId);
        const inspectData = await container.inspect();
        expect(inspectData.State.Running).to.be.true;

        // Verify the volume exists
        const volume = docker.getVolume(volumeName);
        const volumeInspectData = await volume.inspect();
        expect(volumeInspectData.Name).to.equal(testVolumeName);
    });

    it('should return all instances on GET /instances after creation', async () => {
        const response = await request(app).get('/instances');

        expect(response.status).to.equal(200);
        expect(response.body).to.be.an('array');
        expect(response.body.some(instance => instance.userId === testUserId)).to.be.true;
    });
});
