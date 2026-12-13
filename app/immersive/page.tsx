"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, Compass, Lightbulb, LoaderCircle, Search, Sparkles } from "lucide-react";
import "./immersive.css";

type Lesson = { id:string; title:string; category:string; subtitle:string; icon:string; accent:string; intro:string; steps:{title:string;body:string;detail:string}[] };
const lessons:Lesson[] = [
 {id:"soil",title:"Soil: The Living Layer",category:"Agriculture",subtitle:"Travel beneath the surface and discover the living world under our feet.",icon:"🌱",accent:"green",intro:"Soil is not just dirt. It is a layered, living system made of minerals, organic matter, water, air and countless organisms.",steps:[
  {title:"The organic surface",body:"Leaves, crop residues and dead organisms collect at the surface. Decomposers begin turning this material into humus.",detail:"Why it matters: organic matter improves soil structure, water-holding capacity and nutrient cycling."},
  {title:"Topsoil: the root zone",body:"Mineral particles mix with humus, air and water. Many fine roots and active organisms live here.",detail:"Explore: loam balances sand, silt and clay, giving many crops a useful mix of drainage and moisture retention."},
  {title:"Subsoil: storage below",body:"Less organic matter is present, but clay and minerals can accumulate. Roots may travel deeper to reach stored water.",detail:"Field connection: compaction or a hardpan can restrict roots and reduce infiltration."},
  {title:"Parent material",body:"Weathered rock and mineral fragments gradually contribute material from which soil develops.",detail:"Remember: soil formation is slow, shaped by climate, organisms, relief, parent material and time."}
 ]},
 {id:"tractor",title:"Inside a Smart Tractor",category:"Engineering",subtitle:"Follow the signal from a sensor to a moving agricultural machine.",icon:"🚜",accent:"cyan",intro:"A smart tractor combines mechanical systems, sensors, a controller and software to assist field operations.",steps:[
  {title:"Sense the field",body:"Ultrasonic sensors detect nearby obstacles while soil sensors can measure moisture. GPS can provide position outdoors.",detail:"Sensor readings are data, not decisions. They need filtering and sensible thresholds."},
  {title:"The controller decides",body:"A microcontroller such as an ESP32 reads sensor values and runs the control logic.",detail:"Safety rule: stop the motors if readings are invalid, communication is lost or an obstacle is too close."},
  {title:"Motor driver delivers power",body:"The controller sends low-power direction and speed signals to a motor driver. The driver switches power from the battery to the motors.",detail:"Never connect a drive motor directly to an ESP32 GPIO pin. Use a suitable driver and a common ground."},
  {title:"Motion and feedback",body:"The wheels move the tractor. Encoders or other feedback sensors can help estimate speed and detect a stalled motor.",detail:"Test with wheels lifted first, then at low speed in a clear area with an emergency stop."}
 ]},
 {id:"lightning",title:"The Physics of Lightning",category:"Science",subtitle:"Explore how electrical charge separation can create a lightning discharge.",icon:"⚡",accent:"violet",intro:"A thunderstorm can separate electrical charge within a cloud. When the electric field becomes strong enough, a discharge can occur.",steps:[
  {title:"Charge separation",body:"Collisions among ice crystals, graupel and water droplets help redistribute electrical charge inside a storm cloud.",detail:"The exact charge structure varies with storm conditions."},
  {title:"An electric field builds",body:"Separated regions of charge create an electric field between parts of the cloud and sometimes between cloud and ground.",detail:"The field changes as the storm evolves; air is normally an electrical insulator."},
  {title:"The air breaks down",body:"When the local electric field becomes strong enough, air can become conductive along developing ionized paths.",detail:"A lightning channel develops in stages rather than as a simple spark jumping all at once."},
  {title:"Flash and thunder",body:"The hot channel rapidly heats surrounding air. The air expands and produces the sound wave we hear as thunder.",detail:"Lightning is dangerous even when rain has not yet reached your location. Move indoors when thunder is heard."}
 ]},
 {id:"perfume",title:"The Chemistry of Perfume",category:"Chemistry",subtitle:"Follow fragrance molecules from a spray to your sense of smell.",icon:"🧪",accent:"pink",intro:"Perfume is a mixture of volatile fragrance ingredients in a carrier, often alcohol and water. Its ingredients evaporate at different rates.",steps:[
  {title:"A fine mist forms",body:"A spray nozzle breaks liquid into many tiny droplets, spreading the fragrance over a larger area.",detail:"Smaller droplets expose more surface area and help the liquid disperse."},
  {title:"Molecules evaporate",body:"Volatile fragrance molecules move from the liquid into the surrounding air.",detail:"Temperature, airflow and a molecule's volatility affect how quickly it evaporates."},
  {title:"Different notes emerge",body:"Ingredients evaporate at different rates, so the scent can change over time.",detail:"Top, heart and base notes are a useful fragrance description, not strict chemical categories."},
  {title:"Your nose detects them",body:"Odor molecules reach olfactory receptors in the nose, which send signals that the brain interprets as smell.",detail:"People can perceive the same fragrance differently because smell is influenced by biology and experience."}
 ]}
];
const categories=["All","Agriculture","Engineering","Science","Chemistry"];
export default function ImmersiveStudio(){
 const [category,setCategory]=useState("All");
 const [selected,setSelected]=useState("soil");
 const [step,setStep]=useState(0);
 const [topic,setTopic]=useState("");
 const [custom,setCustom]=useState("");
 const [answer,setAnswer]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const lesson=lessons.find(x=>x.id===selected) || lessons[0];
 const filtered=useMemo(()=>lessons.filter(x=>category==="All"||x.category===category),[category]);
 const current=lesson.steps[step];
 function choose(id:string){setSelected(id);setStep(0);setAnswer("");setError("");}
 async function createExploration(e:FormEvent){e.preventDefault();const value=topic.trim();if(!value||busy)return;setBusy(true);setError("");setAnswer("");setCustom(value);try{const res=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({provider:"gemini",messages:[{role:"user",content:"Create an accurate, beginner-friendly immersive learning exploration for this topic: "+value+". Explain it as a guided journey with: a short overview, 4 clearly numbered stages, what the learner should notice at each stage, one real-world connection, and a safety note if relevant. Use plain language and do not claim a 3D simulation is running. Keep it under 550 words."}]})});const data=await res.json();if(!res.ok)throw new Error(data.error||"Could not create this exploration.");setAnswer(data.reply||"No explanation was returned.");}catch(err){setError(err instanceof Error?err.message:"Something went wrong.");}finally{setBusy(false);}}
 return <main className="immersive-shell">
  <header className="immersive-top"><Link href="/" className="back-home"><ArrowLeft size={17}/> <span>Back to chat</span></Link><div className="immersive-brand"><span className="brand-glyph"><Sparkles size={17}/></span> PRANESH <b>AI</b><i> / IMMERSIVE STUDIO</i></div><span className="beta-pill">BETA</span></header>
  <section className="immersive-hero"><div className="eyebrow"><span/> INTERACTIVE LEARNING SPACE</div><h1>Step inside.<br/><em>Understand deeply.</em></h1><p>Explore how the world works through guided visual lessons, interactive stages and AI-created explanations.</p><div className="hero-stats"><span><Compass size={14}/> Guided journeys</span><span><BookOpen size={14}/> Learn step by step</span><span><Sparkles size={14}/> AI topic creator</span></div></section>
  <section className="create-panel"><div className="create-copy"><div className="create-icon"><Sparkles size={19}/></div><div><h2>Create your own exploration</h2><p>Enter any topic and Pranesh AI will build a guided learning journey.</p></div></div><form onSubmit={createExploration} className="topic-form"><div className="topic-input-wrap"><Search size={17}/><input value={topic} onChange={e=>setTopic(e.target.value)} placeholder="e.g. How an ESP32 controls a mini tractor..." aria-label="Topic to explore"/></div><button disabled={busy||!topic.trim()}>{busy?<><LoaderCircle className="spin" size={16}/> Creating</>:<>Create <ArrowRight size={16}/></>}</button></form>{error&&<p className="explore-error">{error}</p>}{answer&&<div className="ai-result"><div className="ai-result-head"><span><Sparkles size={15}/> YOUR AI EXPLORATION</span><button onClick={()=>{setAnswer("");setTopic("");}}>Clear</button></div><h3>{custom}</h3><div className="ai-result-text">{answer}</div></div>}</section>
  <section className="library-section"><div className="section-heading"><div><div className="eyebrow">THE EXPLORATION LIBRARY</div><h2>Choose a world to explore</h2></div><span className="library-count">{filtered.length} EXPERIENCES</span></div><div className="category-row">{categories.map(c=><button key={c} onClick={()=>setCategory(c)} className={category===c?"category-chip active":"category-chip"}>{c}</button>)}</div>
   <div className="experience-grid">{filtered.map(item=><button key={item.id} onClick={()=>choose(item.id)} className={selected===item.id?"experience-card chosen":"experience-card"}><div className={"experience-art "+item.accent}><span className="art-orbit orbit-one"/><span className="art-orbit orbit-two"/><span className="art-emoji">{item.icon}</span><span className="art-tag">{item.category}</span></div><div className="experience-info"><h3>{item.title}</h3><p>{item.subtitle}</p><span className="explore-link">Explore experience <ChevronRight size={14}/></span></div></button>)}</div>
  </section>
  <section className="journey-section"><div className="journey-head"><div><div className="eyebrow">NOW EXPLORING</div><h2>{lesson.title}</h2><p>{lesson.intro}</p></div><span className="journey-icon">{lesson.icon}</span></div><div className="journey-layout"><div className={"visual-stage "+lesson.accent}><div className="stage-grid"/><div className="stage-glow"/><div className="stage-core"><span>{lesson.icon}</span></div><div className="stage-ring ring-a"/><div className="stage-ring ring-b"/><div className="stage-label label-top">DISCOVER</div><div className="stage-label label-bottom">STAGE {step+1} / {lesson.steps.length}</div><div className="stage-caption">{current.title}</div></div><div className="stage-content"><div className="stage-progress">{lesson.steps.map((s,i)=><button aria-label={"Go to stage "+(i+1)} key={s.title} onClick={()=>setStep(i)} className={i===step?"progress-dot current":i<step?"progress-dot done":"progress-dot"}/>)}</div><div className="stage-number">0{step+1} <span>/ 0{lesson.steps.length}</span></div><h3>{current.title}</h3><p className="stage-body">{current.body}</p><div className="notice-card"><Lightbulb size={17}/><p>{current.detail}</p></div><div className="stage-controls"><button className="stage-prev" disabled={step===0} onClick={()=>setStep(v=>Math.max(0,v-1))}>Previous</button><button className="stage-next" onClick={()=>setStep(v=>(v+1)%lesson.steps.length)}>{step===lesson.steps.length-1?"Restart journey":"Next stage"} <ArrowRight size={15}/></button></div></div></div></section>
  <footer className="immersive-footer"><span>PRANESH AI · IMMERSIVE LEARNING STUDIO</span><span>Built for curiosity <Sparkles size={12}/></span></footer>
 </main>;
}
