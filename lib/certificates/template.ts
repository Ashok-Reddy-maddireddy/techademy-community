import sanitizeHtml from 'sanitize-html';
export const certificateWidth=1123,certificateHeight=794;
export const placeholders=['learner_name','webinar_title','webinar_date','issue_date','certificate_id','verification_url','verification_qr'] as const;
export function cleanTemplate(html:string){
 if(new TextEncoder().encode(html).length>2_000_000)throw Error('Template must be under 2 MB, including embedded images.');
 const clean=sanitizeHtml(html,{
  allowedTags:['div','section','p','span','h1','h2','h3','strong','em','b','i','br','hr','img','table','tbody','tr','td'],
  allowedAttributes:{'*':['style'],img:['src','alt','width','height']},
  allowedSchemes:['data'],allowedSchemesByTag:{img:['data']},allowProtocolRelative:false,
  allowedStyles:{'*':{
   'color':[/^(#[0-9a-f]{3,8}|[a-z]+|rgba?\([\d.,\s]+\))$/i],
   'background-color':[/^(#[0-9a-f]{3,8}|[a-z]+|rgba?\([\d.,\s]+\))$/i],
   'font-family':[/^[a-zA-Z ,"'-]+$/],
   'font-size':[/^\d+(\.\d+)?(px|pt|em|%)$/],
   'font-weight':[/^(normal|bold|[1-9]00)$/], 'font-style':[/^(normal|italic)$/],
   'text-align':[/^(left|right|center)$/], 'text-transform':[/^(uppercase|lowercase|capitalize|none)$/],
   'letter-spacing':[/^[\d.]+(px|em)$/], 'line-height':[/^[\d.]+(px|em|%)?$/],
   'position':[/^(relative|absolute)$/], 'display':[/^(block|inline|inline-block|flex|table|table-cell|none)$/],
   'align-items':[/^(center|start|end|flex-start|flex-end)$/], 'justify-content':[/^(center|space-between|flex-start|flex-end)$/],
   'flex-direction':[/^(row|column)$/], 'gap':[/^\d+(px|em)$/],
   'width':[/^(auto|[\d.]+(px|%|mm))$/], 'height':[/^(auto|[\d.]+(px|%|mm))$/],
   'max-width':[/^[\d.]+(px|%)$/], 'max-height':[/^[\d.]+(px|%)$/],
   'top':[/^[\d.]+(px|%)$/], 'left':[/^[\d.]+(px|%)$/], 'right':[/^[\d.]+(px|%)$/], 'bottom':[/^[\d.]+(px|%)$/],
   'margin':[/^(auto|[\d. pxem%]+)$/], 'padding':[/^[\d. pxem%]+$/],
   'border':[/^\d+px (solid|double) #[0-9a-f]{3,8}$/i], 'border-top':[/^\d+px solid #[0-9a-f]{3,8}$/i],
   'border-radius':[/^[\d.]+(px|%)$/], 'box-sizing':[/^border-box$/],
   'overflow':[/^hidden$/], 'overflow-wrap':[/^(anywhere|break-word)$/], 'object-fit':[/^(contain|cover|fill)$/]
  }},
  transformTags:{img:(_tag,attrs)=>{const src=attrs.src||'';return {tagName:'img',attribs:{...attrs,src:/^data:image\/(png|jpeg);base64,[a-z0-9+/=\s]+$/i.test(src)||src==='{{verification_qr}}'?src:''}}}}
 });
 if(!clean.includes('{{learner_name}}')||!clean.includes('{{webinar_title}}'))throw Error('Template must include {{learner_name}} and {{webinar_title}}.');
 return clean;
}
export const defaultTemplate=`<div style="position:relative;width:1123px;height:794px;box-sizing:border-box;padding:32px;background-color:#fffdf8;color:#142b49;font-family:Georgia,serif;overflow:hidden">
<div style="position:absolute;left:20px;top:20px;width:1083px;height:754px;box-sizing:border-box;border:3px solid #b99853"></div>
<div style="position:absolute;left:32px;top:32px;width:1059px;height:730px;box-sizing:border-box;border:1px solid #d9c79f"></div>
<div style="position:absolute;top:66px;left:70px;width:983px;text-align:center;font-family:Arial,sans-serif;font-size:23px;letter-spacing:6px;font-weight:bold">TECHADEMY</div>
<div style="position:absolute;top:133px;left:70px;width:983px;text-align:center;font-size:49px;letter-spacing:3px">CERTIFICATE</div>
<div style="position:absolute;top:198px;left:70px;width:983px;text-align:center;font-family:Arial,sans-serif;font-size:16px;letter-spacing:5px;color:#997832">OF ATTENDANCE</div>
<div style="position:absolute;top:258px;left:70px;width:983px;text-align:center;font-size:19px">This certificate is presented to</div>
<div style="position:absolute;top:305px;left:75px;width:973px;text-align:center;font-size:42px;line-height:1.15;overflow-wrap:anywhere">{{learner_name}}</div>
<div style="position:absolute;top:426px;left:95px;width:933px;text-align:center;font-size:19px">for attending the webinar</div>
<div style="position:absolute;top:465px;left:85px;width:953px;text-align:center;font-size:27px;line-height:1.2;overflow-wrap:anywhere">{{webinar_title}}</div>
<div style="position:absolute;top:554px;left:70px;width:983px;text-align:center;font-size:18px">{{webinar_date}}</div>
<div style="position:absolute;bottom:78px;left:78px;font-family:Arial,sans-serif;font-size:13px;line-height:1.8">ISSUED BY TECHADEMY<br>Issue date: {{issue_date}}</div>
<div style="position:absolute;bottom:75px;right:80px;text-align:center;font-family:Arial,sans-serif;font-size:10px"><img src="{{verification_qr}}" width="96" height="96" alt="Verify certificate"><br>SCAN TO VERIFY</div>
<div style="position:absolute;bottom:44px;left:78px;font-family:Arial,sans-serif;font-size:10px;color:#56647a">Certificate ID: {{certificate_id}}</div>
</div>`;
export function escapeHtml(s:string){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))}
export function renderCertificate(html:string,values:Record<string,string>){return html.replace(/\{\{([a-z_]+)\}\}/g,(_m,key)=>escapeHtml(values[key]||''))}
