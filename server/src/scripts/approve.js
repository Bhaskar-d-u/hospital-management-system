/* Requirement 14: "approved through a trusted administrative process".

   This is a COMMAND LINE script on purpose. An HTTP endpoint would mean the
   approval power lives on the public internet, and whoever found it could
   approve themselves as a doctor. Running this needs shell access to the
   server, which is the trust boundary the requirement is asking for.

   Usage:  npm run approve -- doctor@hospital.test
           npm run approve -- --list
           npm run approve -- --reject someone@hospital.test  */
require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const User = require('../models/User');

(async () => {
  const args = process.argv.slice(2);
  await connectDB(process.env.MONGODB_URI);

  if (args.includes('--list') || args.length === 0) {
    const pending = await User.find({ status: 'pending' }).select('name email role createdAt');
    if (!pending.length) console.log('\nNothing is awaiting approval.\n');
    else {
      console.log('\nAwaiting approval:\n');
      pending.forEach((u) => console.log(`  ${u.role.padEnd(13)} ${u.email.padEnd(34)} ${u.name}`));
      console.log('\nApprove with:  npm run approve -- <email>\n');
    }
    return mongoose.disconnect();
  }

  const reject = args.includes('--reject');
  const email = args.find((a) => !a.startsWith('--'));
  if (!email) { console.error('Give an email address.'); process.exit(1); }

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) { console.error(`No account for ${email}`); process.exit(1); }

  user.status = reject ? 'rejected' : 'active';
  user.approvedAt = new Date();
  user.approvedBy = process.env.USER || 'cli';
  await user.save();

  console.log(`\n  ${user.email} is now ${user.status}.\n`);
  await mongoose.disconnect();
})();
