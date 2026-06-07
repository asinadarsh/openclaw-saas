const createServer = require('./src/server');
const port = process.env.PORT || 3000;

const app = createServer();

app.listen(port, () => {
  console.log(`OpenClaw SaaS API server listening on port ${port}`);
});
