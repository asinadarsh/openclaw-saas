const { expect } = require('chai');
const request = require('supertest');
const sinon = require('sinon');
const createServer = require('../src/server'); // Import the factory function

describe('Error Handling and Edge Cases', () => {
    let app;
    let dockerStub;
    let fetchStub;

    beforeEach(() => {
        dockerStub = {
            createVolume: sinon.stub().resolves(),
            createContainer: sinon.stub(), // This will be rejected in tests
            getContainer: sinon.stub().returns({
                stop: sinon.stub().resolves(),
                remove: sinon.stub().resolves(),
                inspect: sinon.stub().resolves({ State: { Running: false } })
            }),
            listContainers: sinon.stub().resolves([])
        };

        fetchStub = sinon.stub().resolves({
            ok: true,
            status: 200,
            text: sinon.stub().resolves('Caddy route added')
        });

        app = createServer(dockerStub, fetchStub);
    });

    afterEach(() => {
        sinon.restore();
    });

    it('should return 500 when Docker daemon is unavailable during container creation', async () => {
        dockerStub.createContainer.rejects(new Error('Docker daemon not responding'));

        const response = await request(app)
            .post('/instances')
            .send({ userId: 'fail-user', image: 'openclaw-saas:latest' });

        expect(response.status).to.equal(500);
        expect(response.body).to.have.property('error', 'Failed to provision instance');
        expect(dockerStub.createVolume.calledOnce).to.be.true; // Volume creation might still succeed
        expect(dockerStub.createContainer.calledOnce).to.be.true;
        expect(fetchStub.called).to.be.false; // Caddy route should not be attempted
    });

    it('should return 500 when container creation succeeds but starting fails', async () => {
        const mockContainer = {
            id: 'mock-container-id',
            start: sinon.stub().rejects(new Error('Failed to start')),
            remove: sinon.stub().resolves()
        };
        dockerStub.createContainer.resolves(mockContainer);
        dockerStub.getContainer.returns(mockContainer);

        const response = await request(app)
            .post('/instances')
            .send({ userId: 'start-fail-user', image: 'openclaw-saas:latest' });

        expect(response.status).to.equal(500);
        expect(response.body).to.have.property('error', 'Failed to provision instance');
        expect(dockerStub.createVolume.calledOnce).to.be.true;
        expect(dockerStub.createContainer.calledOnce).to.be.true;
        expect(mockContainer.start.calledOnce).to.be.true;
        expect(mockContainer.remove.calledOnce).to.be.true; // Expect cleanup
        expect(fetchStub.called).to.be.false; // Caddy route should not be attempted
    });

    it('should return 500 if Caddy route addition fails', async () => {
        const mockContainer = {
            id: 'mock-container-id',
            start: sinon.stub().resolves(),
            remove: sinon.stub().resolves()
        };
        dockerStub.createContainer.resolves(mockContainer);
        fetchStub.rejects(new Error('Caddy API error')); // Simulate Caddy API failure

        const response = await request(app)
            .post('/instances')
            .send({ userId: 'caddy-fail-user', image: 'openclaw-saas:latest' });

        expect(response.status).to.equal(500);
        expect(response.body).to.have.property('error', 'Failed to provision instance');
        expect(dockerStub.createVolume.calledOnce).to.be.true;
        expect(dockerStub.createContainer.calledOnce).to.be.true;
        expect(mockContainer.start.calledOnce).to.be.true;
        expect(fetchStub.callCount).to.be.at.least(1); // Caddy route should be attempted multiple times due to retry logic
        // Note: The original server.js only logs the Caddy error and re-throws, leading to a 500.
        // It doesn't clean up the Docker container if Caddy fails *after* successful Docker ops.
        // This is an area for potential improvement in the actual server logic.
    }).timeout(10000); // Increased timeout for retries

});
