const { askBot } = require('../server');

module.exports = async function chat(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('allow', 'POST');
    res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Method not allowed.' }));
    return;
  }

  await askBot(req, res);
};
