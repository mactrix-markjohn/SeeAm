(function(){
var mv=document.getElementById('mv'),btn=document.getElementById('ar'),how=document.getElementById('howto'),noar=document.getElementById('noar');
if(!mv)return;
var ch=document.getElementById('chrome');ch.href='intent://'+location.host+location.pathname+'#Intent;scheme=https;package=com.android.chrome;end';
var loaded=false;
mv.addEventListener('load',function(){loaded=true;if(!mv.canActivateAR)noar.hidden=false;});
mv.addEventListener('ar-status',function(e){if(e.detail.status==='failed')noar.hidden=false;});
function start(){if(loaded&&mv.canActivateAR){mv.activateAR();}else if(loaded){noar.hidden=false;}else{mv.addEventListener('load',function(){if(mv.canActivateAR)mv.activateAR();else noar.hidden=false;},{once:true});}}
btn.addEventListener('click',function(){if(!localStorage.getItem('seeam_ar_howto')){how.hidden=false;return;}start();});
document.getElementById('gotit').addEventListener('click',function(){localStorage.setItem('seeam_ar_howto','1');how.hidden=true;start();});
})();