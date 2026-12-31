export const prints = {
  river: {name:'泰晤士河',height:.55},
  boat: {name:'星锑的船',height:1.38},
  phone: {name:'电话亭',height:1.82},
  lamp: {name:'路灯',height:1.82},
};

export const library = Object.fromEntries(Object.entries(prints).map(([kind,item])=>
  ['print_'+kind,{...item,src:'./atlas/prints/'+kind+'.png'}]));
