export type Attendance={email:string;name:string;minutes:number;joins:number};
// RFC 4180 quoting, escaped quotes and multiline fields, with bounded input.
export function parseAttendance(text:string):{rows:Attendance[];sourceRows:number;duplicates:number}{
 if(new TextEncoder().encode(text).length>2_000_000)throw Error('Attendance CSV must be under 2 MB.');
 const table:string[][]=[];let row:string[]=[],cell='',quoted=false;
 text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++}else if(quoted||cell==='')quoted=!quoted;else throw Error('Invalid CSV quoting.');}
  else if(c===','&&!quoted){row.push(cell);cell=''}
  else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))table.push(row);row=[];cell=''}
  else cell+=c;
  if(table.length>10020)throw Error('CSV has too many rows. Maximum 10,000 source rows.');
 }
 if(quoted)throw Error('CSV contains an unclosed quoted field.');
 row.push(cell);if(row.some(v=>v.trim()))table.push(row);
 const norm=(s:string)=>s.toLowerCase().trim().replace(/[_\s]+/g,' ');
 const emailHeaders=['user email','email','email address'];
 const start=table.findIndex(r=>r.some(c=>emailHeaders.includes(norm(c)))&&r.some(c=>['name','name (original name)','attendee name','user name'].includes(norm(c))));
 if(start<0)throw Error('CSV needs Name (Original Name) and User Email columns (or Name and Email).');
 const headers=table[start].map(norm),column=(names:string[])=>headers.findIndex(h=>names.includes(h));
 const ei=column(emailHeaders),ni=column(['name','name (original name)','attendee name','user name']),di=column(['duration (minutes)','duration (min)','total duration (minutes)','minutes','duration']);
 if(di<0)throw Error('Include the Zoom Duration (Minutes) column to confirm attendance.');
 const grouped=new Map<string,Attendance>();let sourceRows=0;
 for(const [i,r] of table.slice(start+1).entries()){
  if(r.length!==headers.length)throw Error('CSV row '+(start+i+2)+' has the wrong number of columns.');
  const email=r[ei].trim().toLowerCase(),name=r[ni].trim()||'Attendee';
  if(email&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>320))throw Error('Invalid email in row '+(start+i+2));
  const value=r[di].trim();if(!/^\d+(\.\d+)?$/.test(value))throw Error('Invalid attendance duration in row '+(start+i+2));
  const minutes=Number(value);if(minutes>100000||name.length>200)throw Error('Invalid attendance values in row '+(start+i+2));
  const key=email||'missing:'+i,old=grouped.get(key);sourceRows++;
  if(old){old.minutes+=minutes;old.joins++}else grouped.set(key,{email,name,minutes,joins:1});
 }
 if(!sourceRows||grouped.size>5000)throw Error('Upload 1 to 5,000 attendees.');
 return {rows:[...grouped.values()],sourceRows,duplicates:sourceRows-grouped.size};
}
