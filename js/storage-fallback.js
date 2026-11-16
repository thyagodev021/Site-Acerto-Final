/* Se o navegador bloquear o localStorage, usa armazenamento em memória */
/* Se o navegador bloquear o localStorage, usa um armazenamento em memória para o site continuar funcionando */
(function(){try{localStorage.setItem('__t','1');localStorage.removeItem('__t');}catch(e){
  var m={};var st={getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}}};
  try{Object.defineProperty(window,'localStorage',{value:st,configurable:true});}catch(e2){}
}})();

