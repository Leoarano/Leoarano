import { NodeIO } from '@gltf-transform/core'; import { prune, dedup, resample, quantize } from '@gltf-transform/functions'; import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { execSync } from 'child_process'; import path from 'path';
const K='/home/user/kaykit-game-assets',O='/home/user/Leoarano/arena/modelos/',io=new NodeIO().registerExtensions(KHRONOS_EXTENSIONS);
const ANIM=['Idle','Running_A','1H_Melee_Attack_Slice_Horizontal','1H_Melee_Attack_Chop','1H_Melee_Attack_Slice_Diagonal','Throw','Hit_A','Death_A','Cheer','PickUp','Blocking'];
const C=K+'/kaykit-character-pack-adventures-1.0/addons/kaykit_character_pack_adventures/Characters/gltf/';
for(const [f,keep] of [['Knight',['Helmet','Cape','Body','Head','Arm','Leg','1H_Sword','Rectangle_Shield','Round_Shield']],['Barbarian',['Hat','Cape','Body','Head','Arm','Leg']],['Rogue',['Cape','Body','Head','Arm','Leg']],['Mage',['Cape','Body','Head','Arm','Leg']]]){
 const d=await io.read(C+f+'.glb');
 for(const a of d.getRoot().listAnimations()) if(f!=='Knight'||!ANIM.includes(a.getName())){a.listChannels().forEach(c=>c.dispose());a.listSamplers().forEach(c=>c.dispose());a.dispose()}
 for(const n of d.getRoot().listNodes()) if(n.getMesh()){const nm=n.getName();if(/Offhand|(Badge|Spike)_Shield|2H|Axe|Knife|Crossbow|Staff|Wand|Spell|Mug|Throwable/.test(nm)||(f!=='Knight'&&/Shield/.test(nm))||!keep.some(k=>nm.includes(k)))n.dispose()}
 console.log(f,d.getRoot().listNodes().filter(n=>n.getMesh()).map(n=>n.getName()).join(' '));
 await d.transform(resample(),dedup(),prune({keepLeaves:true}));await io.write(O+f.toLowerCase()+'.glb',d);}
const find=(n)=>execSync(`find ${K} -name '${n}' | grep -v /fbx | head -1`).toString().trim();
for(const [o,n] of Object.entries({botella:'bottle_A_labeled_green.gltf.glb',silla:'chair.gltf.glb',barril:'barrel_small.gltf.glb',refri:'fridge_A_decorated.gltf'})){
 const d=await io.read(find(n));await d.transform(dedup(),prune());await io.write(O+o+'.glb',d);}
