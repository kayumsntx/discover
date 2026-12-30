import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
const app=express();
app.use(cors());app.use(express.json({limit:'1mb'}));
app.get('/api/health',(_req,res)=>res.json({status:'ok',service:'discover-api',database:mongoose.connection.readyState===1?'connected':'not-connected'}));
const port=Number(process.env.PORT||5000);
async function start(){const uri=process.env.MONGODB_URI;if(uri){try{await mongoose.connect(uri);console.log('MongoDB connected');}catch(error){console.error('MongoDB connection failed:',error);process.exitCode=1;return;}}app.listen(port,'0.0.0.0',()=>console.log(`discover API listening on ${port}`));}
start();