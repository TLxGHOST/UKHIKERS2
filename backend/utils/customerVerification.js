import { randomInt, createHmac } from "node:crypto";
import User from "../models/User.js";
import transporter from "../config/email.js";

const digest = (id, code) => createHmac("sha256", process.env.JWT_SECRET)
  .update("customer-email:" + id + ":" + code).digest("hex");

export async function requestEmailCode(user, res) {
  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  const now = Date.now();
  const hash = digest(user._id, code);
  const changed = await User.updateOne({
    _id: user._id, emailVerifiedAt: null,
    $or: [{ codeSentAt: null }, { codeSentAt: { $lt: new Date(now - 60000) } }]
  }, { $set: { codeHash: hash, codeAttempts: 0, codeSentAt: new Date(now), codeExpiresAt: new Date(now + 600000) } });
  if (changed.modifiedCount) {
    try {
      await transporter.sendMail({from:process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to:{address:user.email,name:user.name}, subject:"Verify your UK Hikers email",
        text:"Your UK Hikers verification code is " + code + ". It expires in 10 minutes. Only enter this code if you requested it."});
    } catch {
      await User.updateOne({_id:user._id,codeHash:hash},{$unset:{codeHash:1,codeSentAt:1,codeExpiresAt:1}});
      return res.status(503).json({verificationRequired:true,message:"Could not send the code. Please request another code shortly."});
    }
  }
  return res.status(202).json({verificationRequired:true,message:"Check your inbox for your verification code. You can request a new code after one minute."});
}

export async function confirmEmailCode(user, code) {
  const eligible = {_id:user._id, isActive:true, emailVerifiedAt:null, codeExpiresAt:{$gt:new Date()}, codeAttempts:{$lt:5}};
  const attempt = await User.findOneAndUpdate(eligible,{$inc:{codeAttempts:1}}).select("+codeHash");
  if (!attempt || attempt.codeHash !== digest(user._id,code)) return false;
  const result = await User.updateOne({_id:user._id,isActive:true,codeHash:attempt.codeHash,emailVerifiedAt:null,codeExpiresAt:{$gt:new Date()}},
    {$set:{emailVerifiedAt:new Date()},$unset:{codeHash:1,codeSentAt:1,codeAttempts:1,codeExpiresAt:1}});
  return result.modifiedCount === 1;
}
