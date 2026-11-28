import { VitePWA } from "vite-plugin-pwa";
import { jsxLocPlugin } from "@builder.io/vite-plugin-jsx-loc";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin, type ViteDevServer } from "vite";
import { publicPlatformScript } from "./server/_core/publicConfig";

const PROJECT_ROOT = import.meta.dirname;
const LOG_DIR = path.join(PROJECT_ROOT, ".manus-logs");
const MAX_LOG_SIZE_BYTES = 1 * 1024 * 1024;
const TRIM_TARGET_BYTES = Math.floor(MAX_LOG_SIZE_BYTES * 0.6);
type LogSource = "browserConsole" | "networkRequests" | "sessionReplay";
function ensureLogDir(){if(!fs.existsSync(LOG_DIR))fs.mkdirSync(LOG_DIR,{recursive:true});}
function trimLogFile(logPath:string,maxSize:number){try{if(!fs.existsSync(logPath)||fs.statSync(logPath).size<=maxSize)return;const lines=fs.readFileSync(logPath,"utf-8").split("\n");const kept:string[]=[];let bytes=0;for(let i=lines.length-1;i>=0;i--){const size=Buffer.byteLength(`${lines[i]}\n`,`utf-8`);if(bytes+size>TRIM_TARGET_BYTES)break;kept.unshift(lines[i]);bytes+=size;}fs.writeFileSync(logPath,kept.join("\n"),"utf-8");}catch{}}
function writeToLogFile(source:LogSource,entries:unknown[]){if(!entries.length)return;ensureLogDir();const p=path.join(LOG_DIR,`${source}.log`);fs.appendFileSync(p,`${entries.map(x=>`[${new Date().toISOString()}] ${JSON.stringify(x)}`).join("\n")}\n`,`utf-8`);trimLogFile(p,MAX_LOG_SIZE_BYTES);}
function vitePluginManusDebugCollector():Plugin{return{name:"manus-debug-collector",transformIndexHtml(html){if(process.env.NODE_ENV==="production")return html;return{html,tags:[{tag:"script",attrs:{src:"/__manus__/debug-collector.js"},injectTo:"head"}]};},configureServer(server:ViteDevServer){server.middlewares.use("/__manus__/logs",(req,res,next)=>{if(req.method!=="POST")return next();let body="";req.on("data",c=>body+=c.toString());req.on("end",()=>{try{const p=JSON.parse(body);if(p.consoleLogs?.length)writeToLogFile("browserConsole",p.consoleLogs);if(p.networkRequests?.length)writeToLogFile("networkRequests",p.networkRequests);if(p.sessionEvents?.length)writeToLogFile("sessionReplay",p.sessionEvents);res.writeHead(200,{"Content-Type":"application/json"});res.end(JSON.stringify({success:true}));}catch(e){res.writeHead(400);res.end(String(e));}});});}};}
function vitePluginPublicPlatformConfig():Plugin{return{name:"manus-public-platform-config",configureServer(server){server.middlewares.use("/api/platform/config.js",(_req,res)=>{res.setHeader("Content-Type","application/javascript");res.setHeader("Cache-Control","no-store");res.end(publicPlatformScript());});},generateBundle(){this.emitFile({type:"asset",fileName:"api/platform/config.js",source:publicPlatformScript()});}};}
const plugins=[vitePluginPublicPlatformConfig(),VitePWA({registerType:"autoUpdate",includeAssets:["favicon.svg"],manifest:{name:"Antojitos POS",short_name:"Antojitos POS",description:"Punto de venta para antojitos con operación offline-first",theme_color:"#ff6b00",background_color:"#f4f6f9",display:"standalone",orientation:"any",start_url:"/",icons:[{src:"/pwa-icon.svg",sizes:"any",type:"image/svg+xml",purpose:"any maskable"}]},workbox:{navigateFallback:"/index.html",globPatterns:["**/*.{js,css,html,svg,woff2}"],globIgnores:["api/platform/config.js"]},devOptions:{enabled:false}}),react(),tailwindcss(),jsxLocPlugin(),vitePluginManusDebugCollector()];
export default defineConfig({plugins,resolve:{alias:{"@":path.resolve(import.meta.dirname,"client","src"),"@shared":path.resolve(import.meta.dirname,"shared"),"@assets":path.resolve(import.meta.dirname,"attached_assets")}},envDir:path.resolve(import.meta.dirname),root:path.resolve(import.meta.dirname,"client"),publicDir:path.resolve(import.meta.dirname,"client","public"),build:{outDir:path.resolve(import.meta.dirname,"dist/public"),emptyOutDir:true},server:{host:true,allowedHosts:[".manuspre.computer",".manus.computer",".manus-asia.computer",".manuscomputer.ai",".manusvm.computer","localhost","127.0.0.1"],fs:{strict:true,deny:[".env",".env.*","*.{crt,pem}","**/.git/**","**/.*","**/.manus-logs/**"]}}});
