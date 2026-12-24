const app = require('./app');
const port = process.env.PORT || 4000;
app.listen(port, process.env.HOST || '0.0.0.0', () => console.log(`LiveLocator API on :${port}`));
