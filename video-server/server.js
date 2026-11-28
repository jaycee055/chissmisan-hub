const express=require("express");
const http=require("http");
const {Server}=require("socket.io");
const app=express();
const server=http.createServer(app);
const io=new Server(server,{cors:{origin:"*",methods:["GET","POST"]}});
const PORT=process.env.PORT||3000;
const rooms=new Map();
app.get("/",(req,res)=>res.send("Chismisan Hub signaling server is online."));
io.on("connection",socket=>{
 socket.on("video:join",({roomId,nickname})=>{
  if(!roomId||!nickname)return;
  const room=String(roomId).slice(0,100),name=String(nickname).slice(0,20);
  socket.data.room=room;socket.data.nickname=name;socket.join(room);
  if(!rooms.has(room))rooms.set(room,new Map());
  const members=rooms.get(room);const peers=[...members.entries()].map(([id,n])=>({id,nickname:n}));
  socket.emit("video:peers",peers);
  members.set(socket.id,name);
  socket.to(room).emit("video:peer-joined",{id:socket.id,nickname:name});
  io.to(room).emit("video:count",{count:members.size});
 });
 socket.on("video:signal",({to,signal})=>{
  if(to&&signal&&socket.data.room)io.to(to).emit("video:signal",{from:socket.id,signal});
 });
 socket.on("video:leave",()=>{
  const room=socket.data.room;if(!room)return;
  socket.to(room).emit("video:peer-left",{id:socket.id});
  const members=rooms.get(room);if(members){members.delete(socket.id);if(!members.size)rooms.delete(room);else io.to(room).emit("video:count",{count:members.size});}
  socket.leave(room);socket.data.room=null;
 });
 socket.on("disconnect",()=>{
  const room=socket.data.room;if(!room)return;
  socket.to(room).emit("video:peer-left",{id:socket.id});
  const members=rooms.get(room);if(members){members.delete(socket.id);if(!members.size)rooms.delete(room);else io.to(room).emit("video:count",{count:members.size});}
 });
});
server.listen(PORT,()=>console.log("Chismisan signaling server listening on",PORT));
