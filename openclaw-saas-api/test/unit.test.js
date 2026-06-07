const { expect } = require('chai');
const sinon = require('sinon');
const request = require('supertest');
const createServer = require('../src/server'); // Import the factory function

describe('Unit Testing: API Endpoints', () => {
    let app;
    let dockerStub;
    let fetchStub;

    beforeEach(() => {
        // Create stubs for Dockerode and fetch
        dockerStub = {
            createVolume: sinon.stub().resolves(),
            createContainer: sinon.stub().resolves({
                id: 'test-container-id',
                start: sinon.stub().resolves(),
                remove: sinon.stub().resolves()
            }),
            getContainer: sinon.stub().returns({
                stop: sinon.stub().resolves(),
                remove: sinon.stub().resolves(),
                inspect: sinon.stub().resolves({ State: { Running: true } })
            }),
            listContainers: sinon.stub().resolves([])
        };

        fetchStub = sinon.stub().resolves({
            ok: true,
            status: 200,
            text: sinon.stub().resolves('Caddy route added')
        });

        // Create the app instance with injected stubs
        app = createServer(dockerStub, fetchStub);
    });

    afterEach(() => {
        sinon.restore(); // Restore all stubs after each test
    });

    it('should respond with 201 for a valid container creation request', async () => {
        const response = await request(app)
            .post('/instances') // Updated to /instances as per server.js
            .send({ userId: 'testuser1', image: 'openclaw-saas:latest' });

        expect(response.status).to.equal(201);
        expect(response.body).to.have.property('userId', 'testuser1');
        expect(response.body).to.have.property('containerId', 'test-container-id');
        expect(dockerStub.createVolume.calledOnce).to.be.true;
        expect(dockerStub.createContainer.calledOnce).to.be.true;
        expect(fetchStub.calledOnce).to.be.true; // Check if Caddy route was attempted
    });

    it('should respond with 400 for an invalid container creation request (missing userId)', async () => {
        const response = await request(app)
            .post('/instances')
            .send({ image: 'openclaw-saas:latest' });
        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error', 'userId is required');
        expect(dockerStub.createVolume.called).to.be.false;
        expect(dockerStub.createContainer.called).to.be.false;
        expect(fetchStub.called).to.be.false;
    });

    it('should respond with 409 if instance already exists', async () => {
        // First request to create an instance
        await request(app)
            .post('/instances')
            .send({ userId: 'existinguser', image: 'openclaw-saas:latest' });

        // Second request for the same user
        const response = await request(app)
            .post('/instances')
            .send({ userId: 'existinguser', image: 'openclaw-saas:latest' });

        expect(response.status).to.equal(409);
        expect(response.body).to.have.property('error', 'Instance already exists');
    });

    it('should return all instances on GET /instances', async () => {
        // Create an instance first
        await request(app)
            .post('/instances')
            .send({ userId: 'user-for-get', image: 'openclaw-saas:latest' });

        const response = await request(app).get('/instances');

        expect(response.status).to.equal(200);
        expect(response.body).to.be.an('array');
        expect(response.body.length).to.be.at.least(1); // At least the one we created
        expect(response.body.some(instance => instance.userId === 'user-for-get')).to.be.true;
    });
});
