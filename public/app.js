const $=id=>document.getElementById(id);
const keys={chat:"genie.chat.v1",notes:"genie.notes.v1",prefs:"genie.prefs.v1"};
let history=[],notes=[],prefs={speak:false,save:true},busy=false;
let recognition=null,listening=false,restartTimer=null,micStream=null,audioContext=null,analyser=null,meterFrame=0,micBaseText="",micFinalText="",micInterimText="";
function read(k,f){try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}}
function persist(){if(prefs.save)localStorage.setItem(keys.chat,JSON.stringify(history.slice(-80)));else localStorage.removeItem(keys.chat)}
function bubble(role,text){const el=document.createElement("div");el.className="bubble "+role;el.textContent=text;$("messages").append(el);$("messages").scrollTop=$("messages").scrollHeight}
function render(){$("messages").replaceChildren();if(!history.length)bubble("genie","I’m here. Tell me what you’re thinking about, and we’ll work through it together.");history.forEach(m=>bubble(m.role==="user"?"user":"genie",m.content))}
function renderNotes(){$("noteList").replaceChildren();notes.forEach((n,i)=>{const row=document.createElement("div");row.className="note";const s=document.createElement("span");s.textContent=n;const edit=document.createElement("button");edit.textContent="Edit";edit.setAttribute("aria-label","Edit note");edit.onclick=()=>{const value=prompt("Edit your note:",notes[i]);if(value!==null&&value.trim()){notes[i]=value.trim().slice(0,500);localStorage.setItem(keys.notes,JSON.stringify(notes));renderNotes()}};const del=document.createElement("button");del.textContent="×";del.setAttribute("aria-label","Delete note");del.onclick=()=>{notes.splice(i,1);localStorage.setItem(keys.notes,JSON.stringify(notes));renderNotes()};row.append(s,edit,del);$("noteList").append(row)})}
async function api(path,opt){const r=await fetch(path,{credentials:"same-origin",...opt,headers:{"content-type":"application/json",...(opt?.headers||{})}}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Request failed ("+r.status+")");return d}
function show(){$("login").classList.add("hidden");$("app").classList.remove("hidden")}
async function send(){if(listening)await stopListening();const text=$("message").value.trim();if(!text||busy)return;$("message").value="";history.push({role:"user",content:text});bubble("user",text);persist();busy=true;$("send").disabled=true;const wait=document.createElement("div");wait.className="bubble genie";wait.textContent="GENIE is thinking…";$("messages").append(wait);try{const d=await api("/api/chat",{method:"POST",body:JSON.stringify({messages:history.slice(-24)})});wait.remove();history.push({role:"assistant",content:d.reply});bubble("genie",d.reply);persist();if(prefs.speak&&"speechSynthesis"in window){speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(d.reply))}}catch(x){wait.textContent=x.message}finally{busy=false;$("send").disabled=false}}
$("send").onclick=send;
$("message").onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send()}};
$("noteForm").onsubmit=e=>{e.preventDefault();const n=$("note").value.trim();if(n){notes.push(n);localStorage.setItem(keys.notes,JSON.stringify(notes));$("note").value="";renderNotes()}};
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));["chat","notes","settings"].forEach(t=>$(t+"Panel").classList.toggle("hidden",b.dataset.tab!==t))});
$("speak").onchange=e=>{prefs.speak=e.target.checked;localStorage.setItem(keys.prefs,JSON.stringify(prefs))};
$("save").onchange=e=>{prefs.save=e.target.checked;persist();localStorage.setItem(keys.prefs,JSON.stringify(prefs))};
$("clear").onclick=()=>{if(confirm("Clear conversation history saved in this browser?")){history=[];persist();render()}};

function stopMeter(){
  if(meterFrame)cancelAnimationFrame(meterFrame);
  meterFrame=0;analyser=null;
  if(audioContext){audioContext.close().catch(()=>{});audioContext=null}
  const meter=$("voiceMeter");if(meter)meter.classList.add("hidden");
  document.querySelectorAll(".voiceBar").forEach(b=>b.style.transform="scaleY(.12)");
}
function startMeter(stream){
  if(!window.AudioContext)return;
  try{
    audioContext=new AudioContext();
    const source=audioContext.createMediaStreamSource(stream);
    analyser=audioContext.createAnalyser();analyser.fftSize=256;source.connect(analyser);
    const data=new Uint8Array(analyser.fftSize),bars=[...document.querySelectorAll(".voiceBar")];
    $("voiceMeter").classList.remove("hidden");
    const draw=()=>{if(!listening||!analyser)return;analyser.getByteTimeDomainData(data);let sum=0;for(const v of data){const n=(v-128)/128;sum+=n*n}const level=Math.min(1,Math.sqrt(sum/data.length)*4.2);bars.forEach((bar,i)=>{const variation=.55+.45*Math.abs(Math.sin((Date.now()/115)+(i*.9)));bar.style.transform="scaleY("+Math.max(.12,level*variation)+")"});meterFrame=requestAnimationFrame(draw)};
    draw();
  }catch(e){micStatus("Recording audio…")}
}
function micStatus(message){$("voiceHint").textContent=message}
function setMicButton(active){const b=$("mic");b.textContent=active?"■ Stop":"🎙";b.setAttribute("aria-label",active?"Stop recording":"Start recording");b.setAttribute("aria-pressed",String(active));b.classList.toggle("listening",active)}
let recorder=null,recordedChunks=[],recordingStream=null,transcribing=false,recordingBaseText="";
function appendTranscript(text){
  const prior=recordingBaseText.trim(),spoken=text.trim();
  $("message").value=[prior,spoken].filter(Boolean).join(prior&&spoken?" ":"");
  $("message").dispatchEvent(new Event("input",{bubbles:true}));
}
async function finishRecording(){
  if(!recorder||recorder.state==="inactive")return;
  micStatus("Finishing recording…");
  await new Promise(resolve=>{
    recorder.addEventListener("stop",resolve,{once:true});
    try{recorder.stop()}catch{resolve()}
  });
  listening=false;setMicButton(false);stopMeter();
  if(recordingStream){recordingStream.getTracks().forEach(t=>t.stop());recordingStream=null}
  const blob=new Blob(recordedChunks,{type:recordedChunks[0]?.type||"audio/webm"});
  recordedChunks=[];recorder=null;
  if(!blob.size){micStatus("No audio was recorded. Please try again.");return}
  transcribing=true;$("send").disabled=true;$("mic").disabled=true;
  micStatus("Turning your speech into text…");
  try{
    const form=new FormData();form.append("audio",blob,"genie-recording.webm");
    const response=await fetch("/api/transcribe",{method:"POST",body:form,credentials:"same-origin"});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(data.error||"Transcription failed ("+response.status+").");
    if(!data.text?.trim())throw Error("I received the recording, but couldn't detect any words. Please try speaking a little closer to the phone.");
    appendTranscript(data.text);
    micStatus("Words captured. Review them or tap Send.");
  }catch(error){micStatus(error.message||"Couldn't transcribe that recording. Please try again.");}
  finally{transcribing=false;$("send").disabled=false;$("mic").disabled=false}
}
async function stopListening(){if(!listening)return;await finishRecording()}
$("mic").onclick=async()=>{
  if(listening){await stopListening();return}
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){micStatus("Audio recording isn't supported in this browser. Update Chrome and try again.");return}
  try{
    recordingBaseText=$("message").value.trim();recordedChunks=[];
    recordingStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    const mime=["audio/webm;codecs=opus","audio/webm","audio/mp4"].find(t=>MediaRecorder.isTypeSupported(t));
    recorder=new MediaRecorder(recordingStream,mime?{mimeType:mime}:{});
    recorder.ondataavailable=e=>{if(e.data&&e.data.size)recordedChunks.push(e.data)};
    recorder.onerror=()=>micStatus("Recording error. Please try again.");
    recorder.start(1000);listening=true;setMicButton(true);micStatus("Recording… tap Stop when you're finished.");startMeter(recordingStream);
  }catch(error){
    if(recordingStream){recordingStream.getTracks().forEach(t=>t.stop());recordingStream=null}
    listening=false;setMicButton(false);micStatus(error.name==="NotAllowedError"?"Microphone permission is blocked. Allow microphone access for this site in Chrome.":"Couldn't start microphone recording: "+(error.message||"Please try again."));
  }
};
let installPrompt;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;$("install").classList.remove("hidden")});
$("install").onclick=async()=>{if(installPrompt){installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$("install").classList.add("hidden")}};
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
(async()=>{history=read(keys.chat,[]);notes=read(keys.notes,[]);prefs={...prefs,...read(keys.prefs,{})};$("speak").checked=prefs.speak;$("save").checked=prefs.save;render();renderNotes();try{const h=await api("/api/health");$("status").textContent="AI "+(h.aiConfigured?"configured":"awaiting key")+" · D1 "+(h.databaseConfigured?"connected":"not connected")}catch{}show()})();