
/** Dreamese CRM — Apps Script standalone web app. Run setupCRM once as the intended Google account owner. */
const EMAIL = 'dreamese.studio@gmail.com';
const SITE = 'https://dreamese.github.io/temp_site/';
const HEADERS = ['Thời gian','Mã yêu cầu','Họ tên','Điện thoại / Zalo','Email','Dự án quan tâm','Dịch vụ','Ngân sách','Nội dung','Trang nguồn','Đồng ý liên hệ','Trạng thái','Thông báo email','Ghi chú'];
const SERVICES = ['Thiết kế kiến trúc','Thiết kế nội thất','Thiết kế cải tạo','Thiết kế kiến trúc & nội thất','Tư vấn khác'];
function setupCRM() {
  const owner = Session.getEffectiveUser().getEmail().trim().toLowerCase();
  const active = Session.getActiveUser().getEmail().trim().toLowerCase();
  if (!owner || owner !== active) throw Error('Hãy chạy setupCRM trực tiếp bằng tài khoản Google sở hữu CRM.');
  const props = PropertiesService.getScriptProperties();
  const savedOwner = props.getProperty('CRM_OWNER_EMAIL');
  if (savedOwner && savedOwner !== owner) throw Error('CRM đã được khởi tạo bởi tài khoản khác.');
  props.setProperty('CRM_OWNER_EMAIL', owner);
  let id = props.getProperty('CRM_ID');
  let book;
  if (id) book = SpreadsheetApp.openById(id);
  else {
    book = SpreadsheetApp.create('Dreamese – CRM');
    props.setProperty('CRM_ID',book.getId());
    book.setSpreadsheetTimeZone('Asia/Ho_Chi_Minh');
    const s = book.getSheets()[0]; s.setName('Leads');
    s.getRange(1,1,1,HEADERS.length).setValues([HEADERS]).setBackground('#263746').setFontColor('#ffffff').setFontWeight('bold').setWrap(true);
    s.setFrozenRows(1); s.setRowHeight(1,36); s.setColumnWidths(1,HEADERS.length,150); s.setColumnWidth(9,380); s.setColumnWidth(10,300); s.setColumnWidth(14,250);
    s.getRange('D:D').setNumberFormat('@'); s.getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm:ss');
    s.getRange('L2:L1000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Mới','Đã liên hệ','Đang báo giá','Đã ký HĐ','Không phù hợp'],true).setAllowInvalid(false).build());
    s.getRange(1,1,s.getMaxRows(),HEADERS.length).createFilter();
  }
  // Trigger the MailApp permission prompt without sending any mail.
  MailApp.getRemainingDailyQuota();
  console.log('CRM URL: ' + book.getUrl());
  console.log('Email nhận thông báo: ' + owner);
  return book.getUrl();
}
function doGet() { return reply_(false,'Vui lòng gửi yêu cầu từ trang dự án Dreamese.'); }
function field_(p,k,n) { return String(p[k]||'').trim().slice(0,n); }
// Force untrusted input to remain literal text (including phone leading zeroes).
function safe_(s) { return s ? "'" + s : ''; }
function reply_(ok, msg) {
  const title=ok?'Đã tiếp nhận yêu cầu':'Chưa tiếp nhận yêu cầu';
  // msg is only chosen from fixed server-side strings, never user input.
  return HtmlService.createHtmlOutput('<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dreamese</title><body style="background:#161616;color:#eee;font:16px system-ui;padding:48px 24px"><main style="max-width:560px;margin:auto"><p style="color:#b48a5a;letter-spacing:4px">DREAMESE</p><h1>'+title+'</h1><p>'+msg+'</p><p><a style="color:#e5c18e" target="_top" href="'+SITE+'index.html#projects">Quay về Dreamese</a></p><p><a style="color:#e5c18e" href="mailto:'+EMAIL+'">Liên hệ email</a></p></main></body></html>').setTitle('Dreamese – '+title);
}
function doPost(e) {
  const p = e && e.parameter || {};
  if (!e || e.contentLength > 24000 || field_(p,'website',200) || p.consent !== 'yes') return reply_(false,'Thông tin chưa hợp lệ. Vui lòng quay lại và kiểm tra biểu mẫu.');
  const name=field_(p,'customer',100),phone=field_(p,'phone',25),email=field_(p,'email',150),project=field_(p,'project',150),service=field_(p,'service',100),budget=field_(p,'budget',100),message=field_(p,'message',3000),source=field_(p,'source',500);
  const digits=phone.replace(/\D/g,'');
  if (!name || digits.length<8 || digits.length>15 || !/^[+0-9().\s-]+$/.test(phone) || !project || !SERVICES.includes(service) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || !/^https:\/\/dreamese\.github\.io\/temp_site\/[A-Za-z0-9_.-]+\.html$/.test(source)) return reply_(false,'Vui lòng kiểm tra họ tên, số điện thoại, email và dịch vụ.');
  const id=PropertiesService.getScriptProperties().getProperty('CRM_ID');
  if (!id) return reply_(false,'Hệ thống chưa được kích hoạt. Vui lòng liên hệ trực tiếp qua email.');
  const cache=CacheService.getScriptCache();
  const key='phone:'+Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,digits));
  const lock=LockService.getScriptLock();
  let row=0, sheet, leadId;
  try {
    if(!lock.tryLock(8000))return reply_(false,'Hệ thống đang bận. Vui lòng thử lại.');
    const count=Number(cache.get('minuteCount')||0);
    if(count>=20 || cache.get(key))return reply_(false,'Yêu cầu gửi quá gần nhau. Vui lòng thử lại sau ít phút.');
    sheet=SpreadsheetApp.openById(id).getSheetByName('Leads'); if(!sheet)throw Error('Missing Leads sheet');
    leadId=Utilities.getUuid();
    sheet.appendRow([new Date(),leadId,safe_(name),safe_(phone),safe_(email),safe_(project),safe_(service),safe_(budget),safe_(message),safe_(source),'Có','Mới','Đang gửi','']);
    row=sheet.getLastRow();
    SpreadsheetApp.flush();
    cache.put(key,'1',120); cache.put('minuteCount',String(count+1),60);
  } catch(err) { return reply_(false,'Không thể lưu yêu cầu. Vui lòng thử lại hoặc liên hệ qua email.'); }
  finally { if(lock.hasLock())lock.releaseLock(); }
  let mailState='Đã gửi';
  try {
    MailApp.sendEmail({to:PropertiesService.getScriptProperties().getProperty('CRM_OWNER_EMAIL') || EMAIL,subject:'[DREAMESE] Yêu cầu tư vấn mới – '+project.replace(/[\r\n]/g,' '),body:['Mã yêu cầu: '+leadId,'Họ tên: '+name,'Điện thoại/Zalo: '+phone,'Email: '+email,'Dự án: '+project,'Dịch vụ: '+service,'Ngân sách: '+budget,'Nội dung: '+message,'Trang nguồn: '+source,'Đã đồng ý liên hệ: Có'].join('\n')});
  } catch(err) {mailState='Chưa gửi – kiểm tra hạn mức / quyền MailApp';}
  try {const match=sheet.getRange(2,2,sheet.getLastRow()-1,1).createTextFinder(leadId).matchEntireCell(true).findNext();if(match)sheet.getRange(match.getRow(),13).setValue(mailState);}catch(err){}
  return reply_(true,'Cảm ơn bạn đã liên hệ Dreamese. Thông tin đã được lưu để studio tư vấn.');
}
