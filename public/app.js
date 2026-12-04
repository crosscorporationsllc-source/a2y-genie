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
async function send(){if(listening)stopListening("Microphone stopped. Sending captured words…");const text=$("message").value.trim();if(!text||busy)return;$("message").value="";history.push({role:"user",content:text});bubble("user",text);persist();busy=true;$("send").disabled=true;const wait=document.createElement("div");wait.className="bubble genie";wait.textContent="GENIE is thinking…";$("messages").append(wait);try{const d=await api("/api/chat",{method:"POST",body:JSON.stringify({messages:history.slice(-24)})});wait.remove();history.push({role:"assistant",content:d.reply});bubble("genie",d.reply);persist();if(prefs.speak&&"speechSynthesis"in window){speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(d.reply))}}catch(x){wait.textContent=x.message}finally{busy=false;$("send").disabled=false}}
$("send").onclick=send;
$("message").onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send()}};
$("noteForm").onsubmit=e=>{e.preventDefault();const n=$("note").value.trim();if(n){notes.push(n);localStorage.setItem(keys.notes,JSON.stringify(notes));$("note").value="";renderNotes()}};
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));["chat","notes","settings"].forEach(t=>$(t+"Panel").classList.toggle("hidden",b.dataset.tab!==t))});
$("speak").onchange=e=>{prefs.speak=e.target.checked;localStorage.setItem(keys.prefs,JSON.stringify(prefs))};
$("save").onchange=e=>{prefs.save=e.target.checked;persist();localStorage.setItem(keys.prefs,JSON.stringify(prefs))};
$("clear").onclick=()=>{if(confirm("Clear conversation history saved in this browser?")){history=[];persist();render()}};

function stopMeter(){
  if(meterFrame)cancelAnimationFrame(meterFrame);
  meterFrame=0;
  if(micStream){micStream.getTracks().forEach(t=>t.stop());micStream=null}
  if(audioContext){audioContext.close().catch(()=>{});audioContext=null}
  analyser=null;
  const meter=$("voiceMeter");if(meter)meter.classList.add("hidden");
  document.querySelectorAll(".voiceBar").forEach(b=>b.style.transform="scaleY(.12)");
}
async function startMeter(){
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext)return;
  try{
    micStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    audioContext=new AudioContext();
    const source=audioContext.createMediaStreamSource(micStream);
    analyser=audioContext.createAnalyser();analyser.fftSize=256;source.connect(analyser);
    const data=new Uint8Array(analyser.fftSize),bars=[...document.querySelectorAll(".voiceBar")];
    $("voiceMeter").classList.remove("hidden");
    const draw=()=>{if(!listening||!analyser)return;analyser.getByteTimeDomainData(data);let sum=0;for(const v of data){const n=(v-128)/128;sum+=n*n}const level=Math.min(1,Math.sqrt(sum/data.length)*4.2);bars.forEach((bar,i)=>{const variation=.55+.45*Math.abs(Math.sin((Date.now()/115)+(i*.9)));bar.style.transform="scaleY("+Math.max(.12,level*variation)+")"});meterFrame=requestAnimationFrame(draw)};
    draw();
  }catch(e){/* Speech recognition can still work if a separate visual meter stream is unavailable. */}
}
function micStatus(message){$("voiceHint").textContent=message}
function setMicButton(active){const b=$("mic");b.textContent=active?"■ Stop":"🎙";b.setAttribute("aria-label",active?"Stop listening":"Start listening");b.setAttribute("aria-pressed",String(active));b.classList.toggle("listening",active)}
function renderMicTranscript(){const spoken=[micFinalText,micInterimText].filter(Boolean).join(" ").trim();$("message").value=[micBaseText,spoken].filter(Boolean).join(" ").trim();}
function stopListening(message="Microphone stopped."){
  listening=false;clearTimeout(restartTimer);
  if(micInterimText){micFinalText=[micFinalText,micInterimText].filter(Boolean).join(" ").trim();micInterimText="";renderMicTranscript();}
  if(recognition){try{recognition.stop()}catch{}}
  stopMeter();setMicButton(false);micStatus(message);
}
function startRecognition(){
  if(!listening||!recognition)return;
  try{recognition.start()}catch(e){if(e.name==="InvalidStateError")return;restartTimer=setTimeout(startRecognition,500)}
}
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
if(SR){
  recognition=new SR();
  recognition.lang=navigator.language||"en-US";
  recognition.continuous=true;
  recognition.interimResults=true;
  recognition.maxAlternatives=1;
  recognition.onstart=()=>{if(listening)micStatus("Listening… pause whenever you like. Tap Stop when finished.")};
  recognition.onresult=e=>{
    let interimText="";
    for(let i=e.resultIndex;i<e.results.length;i++){
      const transcript=e.results[i][0].transcript.trim();
      if(e.results[i].isFinal){if(transcript)micFinalText=[micFinalText,transcript].filter(Boolean).join(" ").trim();}
      else if(transcript)interimText=[interimText,transcript].filter(Boolean).join(" ").trim();
    }
    micInterimText=interimText;renderMicTranscript();
    $("message").dispatchEvent(new Event("input",{bubbles:true}));
    micStatus(interimText?"Hearing: "+interimText:"Words captured. Listening… pause whenever you like.");
  };
  recognition.onerror=e=>{
    if(!listening)return;
    if(["not-allowed","service-not-allowed","audio-capture"].includes(e.error)){
      stopListening(e.error==="not-allowed"||e.error==="service-not-allowed"?"Microphone permission is blocked. Allow it for this site in Chrome.":"Microphone unavailable. Check that no other app is using it.");
    }else if(e.error==="no-speech"){micStatus("Still listening… speak whenever you're ready.");}
    else{micStatus("Reconnecting microphone…");}
  };
  recognition.onend=()=>{
    if(listening){micStatus("Listening… reconnecting after a pause.");restartTimer=setTimeout(startRecognition,350)}
  };
  $("mic").onclick=async()=>{
    if(listening){stopListening();return}
    micBaseText=$("message").value.trim();micFinalText="";micInterimText="";
    listening=true;setMicButton(true);micStatus("Starting microphone…");
    startMeter();
    startRecognition();
  };
}else{
  $("mic").disabled=true;
  micStatus("Speech recognition is not supported in this browser. Try Chrome on Android.");
}
let installPrompt;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;$("install").classList.remove("hidden")});
$("install").onclick=async()=>{if(installPrompt){installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$("install").classList.add("hidden")}};
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
(async()=>{history=read(keys.chat,[]);notes=read(keys.notes,[]);prefs={...prefs,...read(keys.prefs,{})};$("speak").checked=prefs.speak;$("save").checked=prefs.save;render();renderNotes();try{const h=await api("/api/health");$("status").textContent="AI "+(h.aiConfigured?"configured":"awaiting key")+" · D1 "+(h.databaseConfigured?"connected":"not connected")}catch{}show()})();