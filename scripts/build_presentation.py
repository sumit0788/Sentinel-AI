"""Build an editable Sentinel AI case-study deck using only Python's stdlib."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from xml.etree.ElementTree import Element, SubElement, tostring
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'Sentinel_AI_System_Design.pptx'
NOTES = ROOT / 'Sentinel_AI_Presenter_Guide.md'
W, H = 12192000, 6858000
EMU = 914400
NAVY, PANEL, PANEL2 = '07111F', '101E31', '152740'
WHITE, MUTED, CYAN, BLUE, VIOLET = 'F2F7FF', 'A6B5C9', '55D6E8', '5D8BFF', 'A88BFF'
GREEN, AMBER, RED, EDGE = '54D6A0', 'F2B65D', 'FF687D', '233852'
P = 'http://schemas.openxmlformats.org/presentationml/2006/main'
A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
CT = 'http://schemas.openxmlformats.org/package/2006/content-types'
PKG = 'http://schemas.openxmlformats.org/package/2006/relationships'
for prefix, uri in [('p', P), ('a', A), ('r', R)]:
    __import__('xml.etree.ElementTree').etree.ElementTree.register_namespace(prefix, uri)

def el(parent, tag, attrs=None):
    return SubElement(parent, tag, attrs or {})

def tx(shape, text, size=1800, color=WHITE, bold=False, font='Aptos', align='l', valign='ctr', margin=0.08, italic=False):
    body = el(shape, f'{{{P}}}txBody')
    el(body, f'{{{A}}}bodyPr', {'wrap': 'square', 'anchor': valign, 'lIns': str(int(margin*EMU)), 'rIns': str(int(margin*EMU)), 'tIns': str(int(margin*EMU)), 'bIns': str(int(margin*EMU))})
    el(body, f'{{{A}}}lstStyle')
    for line in str(text).split('\n'):
        para = el(body, f'{{{A}}}p')
        el(para, f'{{{A}}}pPr', {'algn': {'l':'l','c':'ctr','r':'r'}.get(align,'l'), 'marB': '180'})
        run = el(para, f'{{{A}}}r')
        props = {'lang':'en-US','sz':str(size),'b':'1' if bold else '0','i':'1' if italic else '0'}
        rp = el(run, f'{{{A}}}rPr', props)
        el(rp, f'{{{A}}}solidFill')
        el(rp[-1], f'{{{A}}}srgbClr', {'val':color})
        el(rp, f'{{{A}}}latin', {'typeface':font})
        el(run, f'{{{A}}}t').text = line
        end = el(para, f'{{{A}}}endParaRPr', {'lang':'en-US','sz':str(size)})
        el(end, f'{{{A}}}solidFill')
        el(end[-1], f'{{{A}}}srgbClr', {'val':color})

class Slide:
    def __init__(self, number, section, title, subtitle=''):
        self.n = number
        self.root = Element(f'{{{P}}}sld', {'showMasterSp':'1'})
        c = el(self.root, f'{{{P}}}cSld')
        tree = el(c, f'{{{P}}}spTree')
        nv = el(tree, f'{{{P}}}nvGrpSpPr'); el(nv, f'{{{P}}}cNvPr', {'id':'1','name':''}); el(nv, f'{{{P}}}cNvGrpSpPr'); el(nv, f'{{{P}}}nvGrpSpPr')
        grp = el(tree, f'{{{P}}}grpSpPr'); el(grp, f'{{{A}}}xfrm')
        self.tree = tree
        self._id = 2
        self.shape(0,0,W,H,fill=NAVY,line=NAVY)
        self.shape(590000,530000,850000,43000,fill=CYAN,line=CYAN)
        self.text(590000,190000,6000000,180000,section.upper(),size=1050,color=CYAN,bold=True)
        self.text(590000,255000,11000000,500000,title,size=2800,bold=True)
        if subtitle: self.text(600000,790000,11000000,320000,subtitle,size=1350,color=MUTED)
        self.shape(590000,6420000,10990000,18000,fill=EDGE,line=EDGE)
        self.text(590000,6460000,7000000,180000,'SENTINEL AI  /  SYSTEM DESIGN CASE STUDY',size=900,color=MUTED)
        self.text(10800000,6460000,600000,180000,f'{number:02d}  /  17',size=900,color=MUTED,align='r')
    def shape(self,x,y,w,h,fill=PANEL,line=EDGE,geom='roundRect',radius=None):
        sp=el(self.tree,f'{{{P}}}sp'); nv=el(sp,f'{{{P}}}nvSpPr'); el(nv,f'{{{P}}}cNvPr',{'id':str(self._id),'name':f'Shape {self._id}'}); self._id+=1; el(nv,f'{{{P}}}cNvSpPr'); el(nv,f'{{{P}}}nvPr')
        pr=el(sp,f'{{{P}}}spPr'); xf=el(pr,f'{{{A}}}xfrm'); el(xf,f'{{{A}}}off',{'x':str(x),'y':str(y)}); el(xf,f'{{{A}}}ext',{'cx':str(w),'cy':str(h)})
        ge=el(pr,f'{{{A}}}prstGeom',{'prst':geom}); el(ge,f'{{{A}}}avLst')
        sf=el(pr,f'{{{A}}}solidFill'); el(sf,f'{{{A}}}srgbClr',{'val':fill})
        ln=el(pr,f'{{{A}}}ln',{'w':'12700'}); ls=el(ln,f'{{{A}}}solidFill'); el(ls,f'{{{A}}}srgbClr',{'val':line})
        return sp
    def text(self,x,y,w,h,value,**opts):
        bg=opts.pop('boxfill',NAVY)
        sp=self.shape(x,y,w,h,fill=bg,line=bg,geom='rect'); tx(sp,value,**opts); return sp
    def card(self,x,y,w,h,title,body,accent=CYAN,body_size=1500):
        self.shape(x,y,w,h,fill=PANEL,line=EDGE)
        self.shape(x,y,58000,h,fill=accent,line=accent,geom='rect')
        self.text(x+150000,y+85000,w-280000,300000,title,size=1650,color=accent,bold=True,boxfill=PANEL)
        self.text(x+150000,y+420000,w-300000,h-490000,body,size=body_size,color=WHITE,valign='t',boxfill=PANEL)
    def pill(self,x,y,w,label,color=CYAN):
        self.shape(x,y,w,310000,fill=PANEL2,line=color)
        self.text(x+25000,y+15000,w-50000,270000,label,size=1100,color=color,bold=True,align='c')
    def arrow(self,x1,y1,x2,y2,color=CYAN):
        # OpenXML line with end arrow; usable for horizontal/vertical and diagonal connectors.
        sp=el(self.tree,f'{{{P}}}sp'); nv=el(sp,f'{{{P}}}nvSpPr'); el(nv,f'{{{P}}}cNvPr',{'id':str(self._id),'name':'Connector'}); self._id+=1; el(nv,f'{{{P}}}cNvSpPr',{'txBox':'0'}); el(nv,f'{{{P}}}nvPr')
        pr=el(sp,f'{{{P}}}spPr'); xf=el(pr,f'{{{A}}}xfrm',{'flipH':'1' if x2<x1 else '0','flipV':'1' if y2<y1 else '0'}); el(xf,f'{{{A}}}off',{'x':str(min(x1,x2)),'y':str(min(y1,y2))}); el(xf,f'{{{A}}}ext',{'cx':str(max(1,abs(x2-x1))),'cy':str(max(1,abs(y2-y1)))})
        ge=el(pr,f'{{{A}}}prstGeom',{'prst':'line'}); el(ge,f'{{{A}}}avLst'); ln=el(pr,f'{{{A}}}ln',{'w':'22000'}); sf=el(ln,f'{{{A}}}solidFill'); el(sf,f'{{{A}}}srgbClr',{'val':color}); el(ln,f'{{{A}}}tailEnd',{'type':'none'}); el(ln,f'{{{A}}}headEnd',{'type':'triangle'})

slides=[]; speaker=[]
def add(s,note): slides.append(s); speaker.append(note)

# 1 — title
s=Slide(1,'Project introduction','SENTINEL AI','Predictive infrastructure monitoring — system design and implementation case study')
s.text(750000,1750000,6900000,760000,'From telemetry signals to\noperator-ready risk insight',size=3100,bold=True)
s.text(780000,3650000,6100000,500000,'Full-stack prototype  •  Tabular ML  •  Live dashboard',size=1650,color=MUTED)
s.pill(790000,4500000,2300000,'UNIVERSITY PROJECT',CYAN); s.pill(3250000,4500000,2200000,'SYSTEM DESIGN',VIOLET)
s.shape(8100000,1700000,2600000,2800000,fill='0B1930',line=BLUE)
for i,c in enumerate([BLUE,VIOLET,CYAN]): s.shape(8300000+i*150000,1950000+i*150000,2200000-300000*i,2300000-300000*i,fill='0B1930',line=c,geom='ellipse')
s.shape(8650000,2200000,1600000,1600000,fill='102645',line=CYAN,geom='ellipse')
s.text(8670000,2730000,1560000,330000,'RISK\nSIGNAL',size=1900,color=CYAN,bold=True,align='c',boxfill='102645')
s.text(780000,5500000,7000000,260000,'Presented by: [Team members]     •     Supervisor: [Guide name]',size=1250,color=MUTED)
add(s,'Introduce Sentinel AI as a full-stack predictive monitoring prototype. Explain that it demonstrates telemetry-to-risk-to-operator guidance with an explicit split between React, Node, and Python. Fill in team and supervisor names before presenting. Set expectations: fleet telemetry is simulated and the ML dataset is synthetic.')

# 2
s=Slide(2,'Introduction','A monitoring console with a predictive layer','One workflow connects telemetry, inference, and an operator-facing response.')
s.card(650000,1650000,3300000,1900000,'OBSERVE','Six seeded server profiles\nMetric history and fleet summary\nFive-second simulated refresh',CYAN)
s.card(4550000,1650000,3300000,1900000,'ASSESS','11 tabular model inputs\nFailure probability and risk bands\nFastAPI model with Node fallback',BLUE)
s.card(8450000,1650000,3300000,1900000,'ACT','Root-cause heuristic\nRecommendation and alert views\nScenario lab and downloadable report',VIOLET)
s.arrow(3950000,2600000,4470000,2600000); s.arrow(7850000,2600000,8370000,2600000)
s.text(850000,4300000,10500000,900000,'Purpose: shorten the path from a changing signal to a clear operator decision.\nCurrent scope: demonstration data and advisory output; no automated remediation.',size=1800,color=WHITE)
add(s,'Describe the value as an integrated workflow, not as an autonomous operations product. The system turns changing metrics into a risk category and advice. Emphasize the boundary: it demonstrates prediction and presentation, but it does not control servers or consume real host telemetry.')

# 3
s=Slide(3,'Problem statement','Infrastructure signals are fragmented','Reactive thresholds can tell an operator that something crossed a limit; they often do not explain the combined pattern.')
s.card(650000,1600000,5000000,1750000,'SIGNAL VOLUME','CPU, memory, disk, latency, temperature and errors are viewed in separate panels.',BLUE)
s.card(6700000,1600000,5000000,1750000,'DIAGNOSIS DELAY','Operators manually correlate symptoms to decide which resource is driving degradation.',AMBER)
s.card(650000,3700000,5000000,1750000,'ALERT FATIGUE','A threshold event can be noisy without severity context or a next-step suggestion.',VIOLET)
s.card(6700000,3700000,5000000,1750000,'MOTIVATION','A multi-feature score can help prioritize investigation before a service outage.',CYAN)
add(s,'Frame the problem in terms of operational work: multiple signals, manual correlation, and prioritization. Avoid unsourced financial claims. The prototype demonstrates a combined feature model and response layer, but the synthetic data means it does not prove fewer outages in a real environment.')

# 4
s=Slide(4,'Goals and objectives','Build a complete, explainable prototype','The engineering goal is integration across the UI, realtime API, identity, and inference boundaries.')
items=[('PRODUCT','Unify fleet status, selected-node detail, alerts and recommendations.',CYAN),('SYSTEM','Separate browser UI, Node orchestration, Python inference and account storage.',BLUE),('ML','Train candidate classifiers; select with ROC-AUC; serve a serialized model.',VIOLET),('SECURITY','Hash credentials, issue JWTs, guard APIs and validate socket handshakes.',GREEN)]
for i,(a,b,c) in enumerate(items): s.card(650000+(i%2)*5900000,1500000+(i//2)*2200000,5300000,1850000,a,b,c,body_size=1650)
s.text(700000,6030000,10000000,230000,'Success criteria are demonstrated functions; production impact and predictive validity remain unverified.',size=1250,color=AMBER)
add(s,'Walk across product, architecture, ML, and security goals. Distinguish implementation goals from outcome claims. The repository implements the pipeline and protected UI; it does not include an objective such as measured uptime improvement.')

# 5
s=Slide(5,'Features and requirements','Operator workflow and implemented modules','Each dashboard feature is backed by live in-process state, an endpoint, or client-side presentation logic.')
flow=[('01  SIGN IN','Credentials / OAuth',CYAN),('02  OVERVIEW','REST snapshot',BLUE),('03  STREAM','Socket.IO updates',VIOLET),('04  INVESTIGATE','Risk + scenario',AMBER),('05  REPORT','Client PDF output',GREEN)]
for i,(t,b,c) in enumerate(flow):
    x=480000+i*2360000; s.card(x,1700000,2050000,1680000,t,b,c,body_size=1350)
    if i<4:s.arrow(x+2070000,2500000,x+2320000,2500000)
s.card(650000,3850000,3400000,1550000,'FLEET','Status counts, average health, server search and selection.',BLUE)
s.card(4550000,3850000,3400000,1550000,'PREDICTION LAB','CPU/RAM/error perturbations → POST /api/predict.',VIOLET)
s.card(8450000,3850000,3400000,1550000,'INCIDENT VIEW','Derived alerts, narrative panels and locally generated report.',CYAN)
add(s,'Present the operator journey from sign-in to report. The overview loads once over REST; the same dashboard then receives Socket.IO snapshots. Prediction lab values are adjusted in the browser and submitted to the protected API. Reports and incident narratives are generated from current state, not stored as an audit trail.')

# 6
s=Slide(6,'Technology stack','Choose the right runtime for each responsibility','The stack is deliberately split between a UI runtime, realtime API orchestration, and Python ML tooling.')
s.card(650000,1500000,3500000,3600000,'CLIENT','React 18 + Router\nVite build\nRecharts\nSocket.IO client\nThree.js visual\nTailwind + CSS',CYAN,body_size=1650)
s.card(4550000,1500000,3500000,3600000,'APPLICATION','Node.js + Express\nSocket.IO server\nPassport OAuth\nJWT + cookies\nPostgreSQL (`pg`)\nHelmet + CORS',BLUE,body_size=1650)
s.card(8450000,1500000,3500000,3600000,'ML / DATA','Python + FastAPI\nPandas / NumPy\nscikit-learn\nXGBoost\nStandardScaler\njoblib artifact',VIOLET,body_size=1650)
s.text(750000,5480000,10500000,400000,'Configured deployment: Vercel static build + HTTP rewrites; live deployment was not verified.',size=1400,color=AMBER)
add(s,'Explain that Node handles API and event connections while Python serves the tabular model using the scientific Python ecosystem. PostgreSQL is only used for accounts. Vercel configuration is present, but the repository does not prove deployment or provide a hosted Python service.')

# 7 HLD
s=Slide(7,'High-level architecture','Decoupled client, application, inference and identity','REST carries snapshots and actions; Socket.IO pushes refreshed state; the ML service is called by Node.')
s.card(500000,1920000,2500000,2350000,'BROWSER','React SPA\nAuthContext\nREST + JWT\nSocket.IO client',CYAN)
s.card(3600000,1920000,2800000,2350000,'NODE / EXPRESS','Auth middleware\nAPI + fleet state\n5 s refresh loop\nJS fallback predictor',BLUE)
s.card(7300000,1920000,2300000,2350000,'PYTHON ML','FastAPI\nInput validation\nScaler + model\nRisk response',VIOLET)
s.card(10100000,1920000,1800000,2350000,'DATA','PostgreSQL\nusers only',GREEN)
s.arrow(3000000,2500000,3520000,2500000); s.arrow(6400000,2500000,7250000,2500000); s.arrow(10100000,3300000,6450000,3300000, GREEN)
s.text(3400000,4500000,4200000,310000,'Google / GitHub OAuth ↔ Passport',size=1400,color=CYAN,align='c')
s.text(3000000,5000000,6200000,380000,'Fleet, alerts, reports and history are in-memory; all clients share the demo state.',size=1400,color=AMBER,align='c')
add(s,'Trace each boundary carefully. The browser uses authenticated REST and Socket.IO. Express manages users, shared demo fleet, predictions, and event emission. FastAPI uses a model bundle. PostgreSQL contains only users. Google/GitHub are identity providers, not AI providers. The JS predictor is invoked when the Python request fails.')

# 8 LLD
s=Slide(8,'Low-level architecture','Responsibilities are divided by module boundary','The core request path moves through route/controller/service/model layers; runtime telemetry orchestration remains centralized in server.js.')
s.card(550000,1550000,3400000,1800000,'FRONTEND','Login.jsx → AuthContext → authService\nDashboard.jsx → REST + socket lifecycle',CYAN,body_size=1400)
s.card(4400000,1550000,3400000,1800000,'AUTH BACKEND','authRoutes → authController\nauthService → jwtService + userModel',BLUE,body_size=1400)
s.card(8250000,1550000,3400000,1800000,'RUNTIME API','server.js owns fleet profiles, prediction calls, summaries, alerts and broadcasts.',VIOLET,body_size=1400)
s.arrow(3950000,2450000,4370000,2450000); s.arrow(7800000,2450000,8220000,2450000)
s.card(1400000,3850000,4300000,1550000,'IDENTITY STORAGE','config/db.js → PostgreSQL pool\nOn DB error → limited in-memory user adapter',GREEN)
s.card(6900000,3850000,4300000,1550000,'INFERENCE SERVICE','ml/api.py loads artifact → validates → scales → predicts → enriches response',AMBER)
s.arrow(3550000,3800000,5550000,3000000,GREEN); s.arrow(9950000,3800000,6200000,3000000,VIOLET)
add(s,'The low-level structure is a mixture of layered modules and centralized runtime orchestration. Explain the user storage adapter as a narrow fallback, not a full alternate database. The JS app remains the owner of global fleet state and refresh logic.')

# 9 AI/ML
s=Slide(9,'AI/ML architecture','Synthetic data → selected classifier → online risk response','The pipeline is the technical core. Be explicit that labels are generated from a synthetic scoring rule.')
labels=[('DATA','100k synthetic rows',CYAN),('SPLIT','stratified 80 / 20',BLUE),('SCALE','fit on train only',VIOLET),('TRAIN','LR / RF / XGB',AMBER),('SELECT','held-out ROC-AUC',GREEN),('SERVE','joblib bundle',CYAN)]
for i,(a,b,c) in enumerate(labels):
    x=350000+i*1980000; s.card(x,1450000,1700000,1250000,a,b,c,body_size=1250)
    if i<5:s.arrow(x+1710000,2060000,x+1960000,2060000)
s.shape(600000,3150000,10800000,1900000,fill='0D1D32',line=BLUE)
s.text(830000,3290000,1800000,350000,'ONLINE FEATURES',size=1300,color=CYAN,bold=True)
s.text(2650000,3250000,8200000,500000,'CPU • RAM • Disk • Temp • Latency • Throughput • Errors • Response • Processes • Uptime • Health',size=1350,color=WHITE)
s.arrow(6600000,3780000,6600000,4230000,VIOLET)
s.text(850000,4350000,10200000,530000,'FastAPI validates → stored scaler → predict_proba → risk bands + heuristic cause/action → Express → dashboard',size=1550,color=WHITE,align='c')
s.text(800000,5350000,10500000,450000,'Reported: 84.02% accuracy / 0.8885 ROC-AUC on all rows (in-sample evaluation). Not a held-out result.',size=1350,color=AMBER,align='c')
add(s,'Walk the training pipeline in sequence and name the 11 inputs. The checked-in artifact is a RandomForestClassifier; the training script can compare logistic regression, random forest, and XGBoost, selecting by ROC-AUC on the split. The evaluator later scores the artifact on the entire CSV, including training records. State 84.02% and 0.8885 only with the in-sample caveat. Confidence and downtime strings are formulas, not calibrated outputs. Root cause and tree explanation are heuristics/global importance rather than causal local attribution.')

# 10 Database
s=Slide(10,'Database design','One persistent entity: user accounts','Telemetry, alerts, reports, prediction history and server profiles are not persisted.')
s.shape(3400000,1550000,5300000,3800000,fill=PANEL,line=CYAN)
s.text(3650000,1650000,4800000,420000,'USERS',size=2200,color=CYAN,bold=True,align='c')
s.text(3750000,2250000,4400000,2450000,'PK  id  SERIAL\nname, email (unique)\npassword hash (nullable)\ngoogle_id / github_id (unique)\nprovider, picture, role\nis_verified\ncreated_at / updated_at',size=1650,color=WHITE,valign='t')
s.card(700000,1900000,2400000,2500000,'INDEXES','Unique lower(email)\nPartial unique provider IDs',BLUE,body_size=1550)
s.card(8900000,1900000,2400000,2500000,'FALLBACK','Process-memory user array\nUsed after DB errors\nVolatile on restart',AMBER,body_size=1500)
s.text(700000,5100000,10500000,450000,'Active runtime persists users only; backend/db.js contains an unused telemetry-schema draft.',size=1450,color=MUTED,align='c')
add(s,'Show the active users entity and its uniqueness constraints. PostgreSQL persists accounts only in the current runtime; telemetry, alerts, and reports are JavaScript objects. A separate backend/db.js declares a server/telemetry/alerts/reports schema and helper functions, but no code imports or invokes it, so it is dormant. The active user fallback loses data at process exit.')

# 11 API/dataflow
s=Slide(11,'API and data flow','Snapshot, stream, and prediction have different roles','REST retrieves initial state and submits actions; Socket.IO sends ongoing dashboard updates.')
s.card(500000,1550000,3300000,1900000,'REST SNAPSHOT','GET /api/dashboard\nAuth via JWT cookie or bearer\nReturns servers, alerts, reports, summary',CYAN,body_size=1400)
s.card(4450000,1550000,3300000,1900000,'PREDICTION REQUEST','POST /api/predict\nScenario feature JSON\nExpress → FastAPI → response',VIOLET,body_size=1400)
s.card(8400000,1550000,3300000,1900000,'REALTIME STREAM','Socket.IO handshake JWT\ntelemetryUpdate every 5 seconds\nShared process state broadcast',BLUE,body_size=1400)
s.card(1500000,3950000,4000000,1250000,'DATA CONTRACT','Node maps errorRate / responseTime / activeProcesses to Python snake_case.',GREEN)
s.card(6500000,3950000,4000000,1250000,'RESPONSE CONTRACT','Probability, riskLevel, recommendation, rootCause, healthScore, downtime, confidence, explanation.',AMBER)
s.arrow(3850000,2500000,4400000,2500000); s.arrow(7750000,2500000,8350000,2500000)
add(s,'Differentiate the request-response snapshot from the push stream and prediction action. Protected routes require auth. The live stream is a shared process-level fleet, not a per-user telemetry feed. The downstream Python API is not itself exposed under the browser’s /api path.')

# 12 sequences
s=Slide(12,'Sequence workflows','Two important journeys: sign-in and inference','The same JWT boundary secures REST and the realtime socket.')
s.card(550000,1550000,5200000,3550000,'AUTHENTICATION','1  Operator submits credentials\n2  Express validates and hashes/verifies\n3  User repository reads/writes account\n4  JWT signed; cookie + JSON token returned\n5  React stores token and resolves user\n6  Protected dashboard snapshot loads',CYAN,body_size=1550)
s.card(6650000,1550000,5200000,3550000,'PREDICTION + BROADCAST','1  Timer perturbs in-memory profile\n2  Express posts features to FastAPI\n3  Scaler + classifier return probability\n4  Thresholds/enrichment produce response\n5  Express refreshes summary and alerts\n6  Socket.IO emits telemetryUpdate',VIOLET,body_size=1550)
s.text(700000,5550000,10500000,300000,'Failure branch: ML request error / timeout → JavaScript fallback predictor.',size=1400,color=AMBER,align='c')
add(s,'Explain how authentication transitions into dashboard access and how a model response becomes a realtime UI refresh. The OAuth alternative redirects to the provider, links/creates a user, sets a cookie, then returns a token query parameter that AuthContext removes from the URL. During prediction, Python errors route to a separate JS fallback.')

# 13 security
s=Slide(13,'Security and authentication','Implemented controls plus production hardening needs','Authentication exists at both HTTP and socket boundaries; authorization is currently authentication-only.')
s.card(550000,1550000,5200000,3400000,'IMPLEMENTED','PBKDF2-SHA256 • 120k iterations\n16-byte random salt • timing-safe compare\nJWT issuer, audience, 7-day default expiry\nHTTP-only auth cookie + bearer header\nHelmet • CORS allowlist • parameterized SQL\nOAuth via Passport Google / GitHub',GREEN,body_size=1450)
s.card(6650000,1550000,5200000,3400000,'REVIEW / HARDEN','JWT also stored in localStorage\nCode fallback secrets exist\nNo role-based authorization\nDemo OAuth fallback path\nNo rate limit or explicit telemetry schema\nIn-memory Passport session store',AMBER,body_size=1450)
s.text(850000,5480000,10300000,420000,'All logged-in users currently share the same fleet snapshot and socket broadcast.',size=1500,color=CYAN,align='c')
add(s,'Correct a common draft discrepancy: PBKDF2 uses 120,000 iterations in source, not 1,000. A JWT may travel both in an HTTP-only cookie and localStorage-backed bearer header/socket handshake. The middleware enforces login but does not use roles for authorization. Mention shared data scope and the listed production gaps candidly.')

# 14 scale/reliability
s=Slide(14,'Scalability and reliability','Graceful fallback today; shared state is the scaling limit','The design is effective as a single-process demonstration; multi-instance deployment needs durable coordination.')
s.card(600000,1600000,5000000,1850000,'RESILIENCE IN CODE','ML request timeout + JS fallback\nPostgreSQL error → memory user store\nHealth endpoints and socket status',GREEN)
s.card(6600000,1600000,5000000,1850000,'CURRENT BOTTLENECKS','Global state in one Node process\nPer-profile inference every 5 seconds\nBroadcast to all sockets in process',AMBER)
s.card(600000,3850000,5000000,1850000,'DEPLOYMENT CONSTRAINT','Serverless rewrites are configured, but timers, global state, persistent sockets and Python service need lifecycle-aware hosting.',RED)
s.card(6600000,3850000,5000000,1850000,'NEXT ARCHITECTURE','Durable telemetry store + event queue\nShared socket adapter / rooms\nBounded inference concurrency\nContainerized long-running services',BLUE)
add(s,'Reliability mechanisms are fallbacks, not high availability. Node state, timer and Socket.IO are process-local. Vercel HTTP rewrites do not provide a running Python process or persistent shared state. Recommend durable telemetry and shared event fanout, but clearly label those as future work.')

# 15 testing/evaluation
s=Slide(15,'Testing and evaluation','Report what was measured — and how','The only verified numerical output here is the existing model evaluator applied to the complete dataset.')
s.text(750000,1550000,3600000,500000,'84.02%',size=3600,color=CYAN,bold=True,align='c')
s.text(750000,2020000,3600000,320000,'Accuracy • full dataset',size=1400,color=MUTED,align='c')
s.text(4650000,1550000,3600000,500000,'0.8885',size=3600,color=VIOLET,bold=True,align='c')
s.text(4650000,2020000,3600000,320000,'ROC-AUC • full dataset',size=1400,color=MUTED,align='c')
s.text(8550000,1550000,3000000,500000,'0.6013',size=3600,color=AMBER,bold=True,align='c')
s.text(8550000,2020000,3000000,320000,'Failure F1 • full data',size=1400,color=MUTED,align='c')
s.card(800000,3000000,5000000,1900000,'CONFUSION MATRIX','TN 71,966   FP 12,397\nFN 3,585    TP 12,052\nFailure recall 0.7707 • precision 0.4929',BLUE,body_size=1550)
s.card(6500000,3000000,5000000,1900000,'EVIDENCE LIMIT','Evaluation script includes training rows.\nNo UI/API test suite or performance benchmark was found.\nDo not present these as independent test metrics.',RED,body_size=1500)
s.text(800000,5480000,10500000,360000,'Next: independent time-based holdout, calibration, PR-AUC, integration tests and load tests.',size=1400,color=CYAN,align='c')
add(s,'Show the three actual numbers only with the full-data caveat. The training script uses a held-out split to select candidates, but the output reported here comes from evaluate_model.py scoring the whole CSV. Explain the class imbalance and precision/recall tradeoff briefly. No frontend/backend automated test suite or response-time benchmark was found.')

# 16 limitations / future
s=Slide(16,'Limitations and future scope','Turn a convincing demo into an operational system','Prioritize data validity and durability before adding autonomous actions.')
s.card(550000,1550000,5200000,3550000,'CURRENT LIMITS','Synthetic labels and telemetry\nNo real collectors or Prometheus link\nNo durable fleet/alert history\nHeuristic cause / confidence / downtime\nIn-sample score only\nNo automated test suite',AMBER,body_size=1500)
s.card(6650000,1550000,5200000,3550000,'REALISTIC NEXT STEPS','Connect real telemetry and define feature contracts\nTime-based holdout + calibration\nPersist fleet and alert lifecycle\nTenant isolation + role policy\nLoad, integration and security testing\nHuman-approved remediation first',CYAN,body_size=1450)
s.text(750000,5650000,10500000,300000,'Self-healing, deep sequence models, notifications and external observability are future ideas—not implemented.',size=1350,color=VIOLET,align='c')
add(s,'Prioritize improvements by dependencies: real data and independent evaluation, then durable state and safe tenancy, then integrations and remediation. LSTM/transformer forecasting, Slack, Kubernetes actions, and real exporters are not implemented in this repository.')

# 17
s=Slide(17,'Conclusion','A complete systems prototype — with honest boundaries','Sentinel AI demonstrates the engineering path from synthetic telemetry through inference to an operator-facing reliability workflow.')
s.card(700000,1650000,3300000,2200000,'ARCHITECTURE','React + Express / Socket.IO\nFastAPI model service\nPostgreSQL user repository',CYAN)
s.card(4550000,1650000,3300000,2200000,'ML CONTRIBUTION','Three candidate classifiers\nROC-AUC model selection\nRisk bands + fallback path',VIOLET)
s.card(8400000,1650000,3300000,2200000,'NEXT PROOF','Real telemetry\nIndependent validation\nDurable and secure operations',GREEN)
s.text(1000000,4500000,10000000,750000,'Thank you\nQuestions?',size=3400,bold=True,color=WHITE,align='c')
add(s,'Close by restating the technical contribution and the next validation steps. Invite questions on the Python/Node boundary, why synthetic data was used, how the fallback works, and why model evaluation must be repeated on unseen operational data.')

def xml_bytes(node): return b'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+tostring(node,encoding='utf-8')

def rels(items):
    r=Element(f'{{{PKG}}}Relationships')
    for rid,typ,target in items: el(r,f'{{{PKG}}}Relationship',{'Id':rid,'Type':typ,'Target':target})
    return xml_bytes(r)

def slide_xml(slide):
    clr=el(slide.root,f'{{{P}}}clrMapOvr'); el(clr,f'{{{A}}}masterClrMapping')
    return xml_bytes(slide.root)

def build():
    content=Element(f'{{{CT}}}Types')
    el(content,f'{{{CT}}}Default',{'Extension':'rels','ContentType':'application/vnd.openxmlformats-package.relationships+xml'})
    el(content,f'{{{CT}}}Default',{'Extension':'xml','ContentType':'application/xml'})
    el(content,f'{{{CT}}}Override',{'PartName':'/ppt/presentation.xml','ContentType':'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml'})
    el(content,f'{{{CT}}}Override',{'PartName':'/ppt/slideMasters/slideMaster1.xml','ContentType':'application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml'})
    el(content,f'{{{CT}}}Override',{'PartName':'/ppt/slideLayouts/slideLayout1.xml','ContentType':'application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml'})
    el(content,f'{{{CT}}}Override',{'PartName':'/ppt/theme/theme1.xml','ContentType':'application/vnd.openxmlformats-officedocument.theme+xml'})
    for i in range(1,len(slides)+1): el(content,f'{{{CT}}}Override',{'PartName':f'/ppt/slides/slide{i}.xml','ContentType':'application/vnd.openxmlformats-officedocument.presentationml.slide+xml'})
    pres=Element(f'{{{P}}}presentation',{'saveSubsetFonts':'1'})
    master_ids=el(pres,f'{{{P}}}sldMasterIdLst'); el(master_ids,f'{{{P}}}sldMasterId',{'id':'2147483648',f'{{{R}}}id':'rId1'})
    size=el(pres,f'{{{P}}}sldSz',{'cx':str(W),'cy':str(H),'type':'screen16x9'}); el(pres,f'{{{P}}}notesSz',{'cx':'6858000','cy':'9144000'})
    ids=el(pres,f'{{{P}}}sldIdLst')
    for i in range(1,len(slides)+1): el(ids,f'{{{P}}}sldId',{'id':str(255+i),f'{{{R}}}id':f'rId{i+1}'})
    master=Element(f'{{{P}}}sldMaster'); c=el(master,f'{{{P}}}cSld'); t=el(c,f'{{{P}}}spTree'); nv=el(t,f'{{{P}}}nvGrpSpPr'); el(nv,f'{{{P}}}cNvPr',{'id':'1','name':''}); el(nv,f'{{{P}}}cNvGrpSpPr'); el(nv,f'{{{P}}}nvGrpSpPr'); gp=el(t,f'{{{P}}}grpSpPr'); el(gp,f'{{{A}}}xfrm')
    clr=el(master,f'{{{P}}}clrMap');
    for k,v in [('bg1','lt1'),('tx1','dk1'),('bg2','lt2'),('tx2','dk2'),('accent1','accent1'),('accent2','accent2'),('accent3','accent3'),('accent4','accent4'),('accent5','accent5'),('accent6','accent6'),('hlink','hlink'),('folHlink','folHlink')]: clr.set(k,v)
    ml=el(master,f'{{{P}}}sldLayoutIdLst'); el(ml,f'{{{P}}}sldLayoutId',{'id':'1',f'{{{R}}}id':'rId1'})
    styles=el(master,f'{{{P}}}txStyles')
    for name in ['titleStyle','bodyStyle','otherStyle']:
        style=el(styles,f'{{{P}}}{name}'); lvl=el(style,f'{{{A}}}lvl1pPr',{'marL':'0','indent':'0'}); el(lvl,f'{{{A}}}defRPr',{'sz':'1800','kern':'1200'}); el(lvl[-1],f'{{{A}}}solidFill'); el(lvl[-1][-1],f'{{{A}}}schemeClr',{'val':'tx1'}); el(lvl[-1],f'{{{A}}}latin',{'typeface':'Aptos'})
    layout=Element(f'{{{P}}}sldLayout',{'type':'blank','preserve':'1'}); lc=el(layout,f'{{{P}}}cSld'); lt=el(lc,f'{{{P}}}spTree'); ln=el(lt,f'{{{P}}}nvGrpSpPr'); el(ln,f'{{{P}}}cNvPr',{'id':'1','name':''}); el(ln,f'{{{P}}}cNvGrpSpPr'); el(ln,f'{{{P}}}nvGrpSpPr'); lg=el(lt,f'{{{P}}}grpSpPr'); el(lg,f'{{{A}}}xfrm'); el(layout,f'{{{P}}}clrMapOvr');
    theme=Element(f'{{{A}}}theme',{'name':'Sentinel AI'}); te=el(theme,f'{{{A}}}themeElements'); cs=el(te,f'{{{A}}}clrScheme',{'name':'Sentinel'}); el(cs,f'{{{A}}}dk1'); el(cs[-1],f'{{{A}}}srgbClr',{'val':NAVY}); el(cs,f'{{{A}}}lt1'); el(cs[-1],f'{{{A}}}srgbClr',{'val':WHITE})
    for name,col in [('dk2','101E31'),('lt2','A6B5C9'),('accent1',CYAN),('accent2',BLUE),('accent3',VIOLET),('accent4',GREEN),('accent5',AMBER),('accent6',RED)]: el(cs,f'{{{A}}}{name}'); el(cs[-1],f'{{{A}}}srgbClr',{'val':col})
    el(cs,f'{{{A}}}hlink'); el(cs[-1],f'{{{A}}}srgbClr',{'val':BLUE}); el(cs,f'{{{A}}}folHlink'); el(cs[-1],f'{{{A}}}srgbClr',{'val':VIOLET})
    fonts=el(te,f'{{{A}}}fontScheme',{'name':'Aptos'}); major=el(fonts,f'{{{A}}}majorFont'); el(major,f'{{{A}}}latin',{'typeface':'Aptos Display'}); el(major,f'{{{A}}}ea',{'typeface':''}); el(major,f'{{{A}}}cs',{'typeface':''}); minor=el(fonts,f'{{{A}}}minorFont'); el(minor,f'{{{A}}}latin',{'typeface':'Aptos'}); el(minor,f'{{{A}}}ea',{'typeface':''}); el(minor,f'{{{A}}}cs',{'typeface':''})
    fmt=el(te,f'{{{A}}}fmtScheme',{'name':'Sentinel'}); fl=el(fmt,f'{{{A}}}fillStyleLst'); el(fl,f'{{{A}}}solidFill'); el(fl[-1],f'{{{A}}}schemeClr',{'val':'phClr'}); lnlist=el(fmt,f'{{{A}}}lnStyleLst'); el(lnlist,f'{{{A}}}ln',{'w':'6350'}); ef=el(fmt,f'{{{A}}}effectStyleLst'); el(ef,f'{{{A}}}effectStyle'); el(ef[-1],f'{{{A}}}effectLst'); bg=el(fmt,f'{{{A}}}bgFillStyleLst'); el(bg,f'{{{A}}}solidFill'); el(bg[-1],f'{{{A}}}schemeClr',{'val':'phClr'})
    with ZipFile(OUT,'w',ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml',xml_bytes(content))
        z.writestr('_rels/.rels',rels([('rId1','http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument','ppt/presentation.xml')]))
        z.writestr('ppt/presentation.xml',xml_bytes(pres))
        pr=[('rId1','http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster','slideMasters/slideMaster1.xml')]
        pr += [(f'rId{i+2}','http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide',f'slides/slide{i}.xml') for i in range(1,len(slides)+1)]
        z.writestr('ppt/_rels/presentation.xml.rels',rels(pr))
        z.writestr('ppt/slideMasters/slideMaster1.xml',xml_bytes(master))
        z.writestr('ppt/slideMasters/_rels/slideMaster1.xml.rels',rels([('rId1','http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout','../slideLayouts/slideLayout1.xml'),('rId2','http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme','../theme/theme1.xml')]))
        z.writestr('ppt/slideLayouts/slideLayout1.xml',xml_bytes(layout))
        z.writestr('ppt/slideLayouts/_rels/slideLayout1.xml.rels',rels([('rId1','http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster','../slideMasters/slideMaster1.xml')]))
        z.writestr('ppt/theme/theme1.xml',xml_bytes(theme))
        for i,s in enumerate(slides,1):
            z.writestr(f'ppt/slides/slide{i}.xml',slide_xml(s))
            z.writestr(f'ppt/slides/_rels/slide{i}.xml.rels',rels([('rId1','http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout','../slideLayouts/slideLayout1.xml')]))
    guide=['# Sentinel AI — Presenter Guide','', 'Speaker notes for [Sentinel_AI_System_Design.pptx](Sentinel_AI_System_Design.pptx). Replace the team and supervisor placeholders on slide 1.','']
    for i,(s,n) in enumerate(zip(slides,speaker),1): guide += [f'## Slide {i}: {s.root.find(f".//{{{P}}}t").text if False else [x.text for x in s.root.iter(f"{{{A}}}t") if x.text][1]}','',n,'']
    NOTES.write_text('\n'.join(guide),encoding='utf-8')
    print(f'Created {OUT} ({len(slides)} slides) and {NOTES}')

if __name__ == '__main__': build()
