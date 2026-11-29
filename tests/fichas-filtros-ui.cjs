const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'C:/Users/JOSE/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const appRoot=path.resolve(process.env.FILTER_APP_ROOT||(fs.existsSync('output/filtros-eventos-ap-20261128/source/dist/index.html')?'output/filtros-eventos-ap-20261128/source':'.'));
const dist=path.join(appRoot,'dist'), output=path.resolve(process.env.FILTER_OUTPUT||'output/qa/filtros-20261128');
const port=Number(process.env.FILTER_PORT||5193), brands=(process.env.TEST_BRAND||'donofrio,jugueton').split(',');
fs.mkdirSync(output,{recursive:true});
const server=http.createServer((req,res)=>{
  const p=path.resolve(dist,'.'+decodeURIComponent(req.url.split('?')[0]));
  const file=p.startsWith(dist+path.sep)&&fs.existsSync(p)&&fs.statSync(p).isFile()?p:path.join(dist,'index.html');
  res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':file.endsWith('.jpg')?'image/jpeg':'text/html');
  res.end(fs.readFileSync(file));
});
async function ids(page) { return page.getByRole('checkbox',{name:/Seleccionar ficha #/}).evaluateAll(nodes=>nodes.map(n=>Number(n.closest('label').textContent.match(/#(\d+)/)[1])).sort((a,b)=>a-b)); }
async function expectIds(page,values) { await page.waitForFunction(expected=>{const actual=[...document.querySelectorAll('label')].filter(n=>/Seleccionar ficha #/.test(n.textContent)).map(n=>Number(n.textContent.match(/#(\d+)/)[1])).sort((a,b)=>a-b);return JSON.stringify(actual)===JSON.stringify(expected);},values);assert.deepEqual(await ids(page),values); }
(async()=>{
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
  try{
    for(const brand of brands) {
      const context=await browser.newContext({viewport:{width:1365,height:1000},timezoneId:'America/Lima'});
      const page=await context.newPage(), errors=[];page.on('pageerror',e=>errors.push(e.message));
      const today=await page.evaluate(()=>new Date().toLocaleDateString('en-CA'));
      const shift=n=>{const d=new Date(today+'T12:00:00');d.setDate(d.getDate()+n);return d.toISOString().slice(0,10);};
      const make=(id,opts={})=>({id,brand,titulo:'Ficha de prueba',cliente_nombre:'CLIENTE DE PRUEBA',cliente_celular:'999000000',distrito:'San Isidro',direccion:'Calle de prueba',transporte:'cumpleanos',fecha_evento:today,fecha_reserva:'2026-01-01',hora_entrega:'14:00',hora_recojo:'19:00',tipo_evento:'Cumpleaños',created_at:'2026-11-01T12:00:00Z',es_cotizacion:false,es_credito:false,cotizacion:100,descuento:0,paquetes:[],productosSueltos:[],recursos:[],personal:[],carritos:[],abonos:[],...opts});
      const fichas=[
        make(254,{es_credito:true,transporte:'delivery'}),
        make(255,{es_credito:true,fecha_evento:shift(-1),fecha_evento_fin:shift(1),abonos:[{id:1,monto:50}]}),
        make(256,{es_credito:true,transporte:'delivery',fecha_evento:shift(1),abonos:[{id:2,monto:100}]}),
        make(257,{transporte:'delivery',distrito:'Miraflores'}),
        make(258,{es_cotizacion:true}),
        make(1254,{titulo:'Cumpleaños de ejemplo',fecha_evento:shift(1)}),
        ...Array.from({length:10},(_,i)=>make(260+i,{distrito:'Miraflores',fecha_evento:shift(1)})),
      ];
      await context.addInitScript(brand=>{
        localStorage.setItem('authToken','TOKEN_FILTROS_PRUEBA');
        localStorage.setItem('authUser',JSON.stringify({id:'operador-local',nombre:'OPERADOR LOCAL',rol:'admin',brand}));
        localStorage.setItem(brand+':authToken','TOKEN_FILTROS_PRUEBA');
        localStorage.setItem(brand+':authUser',JSON.stringify({id:'operador-local',nombre:'OPERADOR LOCAL',rol:'admin',brand}));
        localStorage.setItem('selectedBrand',brand);
      },brand);
      await context.route('**/*',async route=>{
        const u=new URL(route.request().url()), i=u.pathname.indexOf('/api/');
        if(i<0){if(u.hostname!=='127.0.0.1')return route.abort();return route.continue();}
        const endpoint=u.pathname.slice(i+4);
        const data=endpoint==='/fichas'?fichas:endpoint.startsWith('/fichas/')?fichas.find(f=>f.id===Number(endpoint.split('/')[2]))||[]:endpoint==='/tarifas-envio'?[{id:1,distrito:'San Isidro',costo_delivery:20,costo_cumpleanos:50},{id:2,distrito:'Miraflores',costo_delivery:20,costo_cumpleanos:50}]:[];
        await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
      });
      await page.goto('http://127.0.0.1:'+port+'/dashboard/fichas');
      const credit=page.getByRole('combobox',{name:'Filtrar reservas a crédito'});
      const mode=page.getByRole('combobox',{name:'Filtrar por modalidad'});
      const payment=page.getByRole('group',{name:'Filtrar por estado de pago'});
      const search=page.getByRole('textbox',{name:'Buscar fichas'});
      await page.getByRole('checkbox',{name:/Seleccionar ficha #/}).first().waitFor();
      assert.equal(await ids(page).then(x=>x.length),10);
      await page.getByRole('button',{name:'Siguiente',exact:true}).last().click();
      await page.waitForFunction(()=>[...document.querySelectorAll('label')].filter(n=>/Seleccionar ficha #/.test(n.textContent)).length===6);
      await credit.selectOption('credito');
      await expectIds(page,[254,255,256]);
      await payment.getByRole('button',{name:'Pendiente',exact:true}).click();await expectIds(page,[254]);
      await payment.getByRole('button',{name:'Parcial',exact:true}).click();await expectIds(page,[255]);
      await payment.getByRole('button',{name:'Completado',exact:true}).click();await expectIds(page,[256]);
      await payment.getByRole('button',{name:'Todos',exact:true}).click();
      await mode.selectOption('delivery');await expectIds(page,[254,256]);
      await page.getByRole('combobox',{name:'Filtrar por distrito'}).selectOption('San Isidro');
      await search.fill('#0254');await expectIds(page,[254]);
      await page.getByRole('button',{name:'Registrar abono',exact:true}).first().click();
      await page.getByRole('heading',{name:'Registrar Abono',exact:true}).waitFor();
      await page.getByRole('button',{name:'Cancelar',exact:true}).click();
      // El filtro principal selecciona fecha del EVENTO, aunque contacto sea de enero.
      await search.fill('');
      const eventPicker=page.getByText('Fecha del evento',{exact:true}).locator('..');
      await eventPicker.getByRole('button').first().click();
      await page.locator('.rdp-month').first().locator('button.rdp-day:not(.rdp-day_outside)').filter({hasText:new RegExp('^'+Number(today.slice(-2))+'$')}).click();
      await page.getByRole('button',{name:'Aplicar',exact:true}).click();
      await expectIds(page,[254]);
      await mode.selectOption('Todos');await expectIds(page,[254,255]);
      await page.getByRole('button',{name:'Limpiar filtros',exact:true}).click();
      for(const term of ['254','0254','#0254','#000254','Ficha #0254']) {await search.fill(term);await expectIds(page,[254]);}
      await search.fill('1254');await expectIds(page,[1254]);
      await search.fill('cumpleanos de ejemplo');await expectIds(page,[1254]);
      await page.getByRole('button',{name:'Limpiar filtros',exact:true}).click();
      await credit.selectOption('sin_credito');
      assert.equal((await ids(page)).includes(254),false);
      await page.getByText('Más filtros',{exact:true}).click();
      assert.ok(await page.getByText('Fecha de contacto del cliente',{exact:true}).isVisible());
      await page.getByText('Más filtros',{exact:true}).click();
      await credit.selectOption('credito');await mode.selectOption('delivery');await expectIds(page,[254,256]);
      await page.screenshot({path:path.join(output,brand+'-escritorio.png'),fullPage:true});
      await page.setViewportSize({width:390,height:844});
      await page.waitForTimeout(350);
      await credit.locator('..').locator('..').locator('..').screenshot({path:path.join(output,brand+'-movil.png')});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      await context.close();
      console.log(brand+': crédito y pago independientes, delivery, búsqueda exacta, fecha evento/intervalo, paginación, abono y móvil OK');
    }
    fs.writeFileSync(path.join(output,'result.json'),JSON.stringify({passed:true,brands,appRoot,date:new Date().toISOString()},null,2));
  }catch(error){
    for(const context of browser.contexts())for(const page of context.pages())await page.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});
    throw error;
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
