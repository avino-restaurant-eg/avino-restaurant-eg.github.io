const PX=id=>'https://images.pexels.com/photos/'+id+'/pexels-photo-'+id+'.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=400&h=300';const IMG={1:PX(38100996),2:PX(27565825),3:PX(5419029),4:PX(6542792),5:PX(25440737),6:PX(36946682),7:PX(3219547),8:PX(36183209),9:PX(29066516),10:PX(27548800),11:PX(32791469),12:PX(37680620)};const imgOf=m=>m.img||IMG[m.id]||'';
const KEY='avino_db_v1';
const seed=()=>{const d=(n,h)=>{const t=new Date();t.setDate(t.getDate()-n);t.setHours(h,15,0,0);return t.toISOString()};
const menu=[
{id:1,cat:'Starters',name:'Burrata & Heirloom Tomato',desc:'Creamy burrata, basil oil, aged balsamic',price:260,on:true},
{id:2,cat:'Starters',name:'Crispy Calamari',desc:'Lemon aioli, charred lime, chili flakes',price:240,on:true},
{id:3,cat:'Starters',name:'Wild Mushroom Soup',desc:'Truffle cream, toasted sourdough',price:180,on:true},
{id:4,cat:'Mains',name:'Grilled Ribeye 300g',desc:'Garlic butter, roasted potatoes, seasonal greens',price:780,on:true},
{id:5,cat:'Mains',name:'Seared Sea Bass',desc:'Saffron risotto, lemon beurre blanc',price:560,on:true},
{id:6,cat:'Mains',name:'Truffle Tagliatelle',desc:'Fresh pasta, parmesan, black truffle',price:420,on:true},
{id:7,cat:'Mains',name:'Avino Burger',desc:'Wagyu blend, smoked cheddar, brioche, fries',price:380,on:true},
{id:8,cat:'Desserts',name:'Molten Chocolate Cake',desc:'Vanilla gelato, salted caramel',price:190,on:true},
{id:9,cat:'Desserts',name:'Tiramisu',desc:'Espresso-soaked savoiardi, mascarpone',price:170,on:true},
{id:10,cat:'Drinks',name:'Fresh Mint Lemonade',desc:'House-made, lightly sweet',price:90,on:true},
{id:11,cat:'Drinks',name:'Espresso Tonic',desc:'Double shot, tonic, orange peel',price:110,on:true},
{id:12,cat:'Drinks',name:'Sparkling Hibiscus',desc:'Karkade, ginger, sparkling water',price:100,on:false}];
const names=['Omar Hassan','Nour Ali','Karim Samy','Laila Adel','Youssef Magdy','Mona Fathy','Hadeer Said','Tarek Wael'];
const st=['New','Preparing','Ready','Completed','Completed','Completed','Completed','Cancelled'];
const orders=[];for(let i=0;i<22;i++){const a=menu[i%7],b=menu[(i*3+2)%11];const items=[{id:a.id,name:a.name,price:a.price,qty:1+i%2},{id:b.id,name:b.name,price:b.price,qty:1}];
orders.push({id:1001+i,customer:names[i%8],phone:'+20 10'+(10000000+i*7331),type:i%3?'Delivery':'Pickup',items,total:items.reduce((s,x)=>s+x.price*x.qty,0),status:i<3?st[i]:st[3+i%4],at:d(Math.floor((21-i)/3),12+i%9)})}
orders.reverse();
const res=[];const rn=['Salma Nabil','Ahmed Fouad','Dina Ragab','Mostafa Gamal','Rana Tarek','Hossam Adly'];
rn.forEach((n,i)=>{const t=new Date();t.setDate(t.getDate()+i%3);res.push({id:501+i,name:n,phone:'+20 11'+(20000000+i*911),guests:2+i%5,date:t.toISOString().slice(0,10),time:['19:00','20:00','21:00','20:30','19:30','21:30'][i],note:i==2?'Birthday, window table':'',status:i<2?'Confirmed':i==5?'Cancelled':'Pending'})});
return{menu,orders,res,settings:{name:'Avino',tagline:'Modern Mediterranean kitchen',phone:'+20 128 525 2759',email:'hello@avino.com',address:'Corniche Road, Alexandria, Egypt',hours:'Daily 12:00 PM - 12:00 AM',delivery:30,tax:14}}};
const DB={get(){let x=localStorage.getItem(KEY);if(!x){const s=seed();localStorage.setItem(KEY,JSON.stringify(s));return s}return JSON.parse(x)},save(d){localStorage.setItem(KEY,JSON.stringify(d))},reset(){localStorage.removeItem(KEY);location.reload()}};
const egp=n=>'EGP '+Number(n).toLocaleString('en-US');
