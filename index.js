const express = require('express');
const { identify } = require('./identify');

const app = express();
app.use(express.json());

app.post('/identify', (req, res) => {
  let { email, phoneNumber } = req.body || {};
  if (email === undefined && phoneNumber === undefined) {
    return res.status(400).json({ error: 'Either email or phoneNumber is required' });
  }
  if (phoneNumber !== undefined && phoneNumber !== null) {
    phoneNumber = String(phoneNumber);
  }
  if (email !== undefined && email !== null) {
    email = String(email).trim();
  }
  if (email === '') email = null;
  if (phoneNumber === '') phoneNumber = null;

  const result = identify(email, phoneNumber);
  if (result.error) {
    return res.status(400).json(result);
  }
  res.status(200).json(result);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Bitespeed Identify server running at http://localhost:${PORT}`);
});

module.exports = app;
