const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

module.exports = function loadEnv() {
  dotenv.config({ path: path.resolve(__dirname, '../../.env') });

  const rootEnvPath = path.resolve(__dirname, '../../../.env');
  if (!fs.existsSync(rootEnvPath)) return;

  const rootEnv = dotenv.parse(fs.readFileSync(rootEnvPath, 'utf8'));
  if (!process.env.MSG91_WIDGET_ID && rootEnv.WIDGET_ID) {
    process.env.MSG91_WIDGET_ID = rootEnv.WIDGET_ID;
  }
  if (!process.env.MSG91_TOKEN_AUTH && rootEnv.TOKEN_AUTH) {
    process.env.MSG91_TOKEN_AUTH = rootEnv.TOKEN_AUTH;
  }
};
