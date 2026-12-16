"use client";
import { useEffect, useState } from "react";
export default function InstallApp(){
 const [evt,setEvt]=useState<any>(null); const [show,setShow]=useState(false);
 useEffect(()=>{ const h=(e:any)=>{e.preventDefault();setEvt(e);setShow(true)}; window.addEventListener("beforeinstallprompt",h); return ()=>window.removeEventListener("beforeinstallprompt",h)},[]);
 if(!show) return null;
 return <button onClick={async()=>{evt?.prompt(); await evt?.userChoice; setShow(false)}} className="fixed bottom-4 inset-x-4 z-50 mx-auto max-w-sm rounded-2xl bg-emerald-600 px-4 py-3 font-bold text-white shadow-xl">📲 ایپ انسٹال کریں — Install TijaroKhata</button>
}
