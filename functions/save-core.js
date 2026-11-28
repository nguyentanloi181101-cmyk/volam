'use strict';
const KEYS=new Set(["pve_progress", "team_ids", "team_slots", "team_cap", "hero_stat_ov", "hero_role", "hero_prog", "acc_level", "acc_exp", "player_name", "ts_bag", "ts_shards", "lt_bag", "lt_shards", "eq_bag", "eq_lv", "eq_mount", "eq_reward_done", "auto_battle", "pvp_state", "audio_set", "sta_state", "gold_val", "silver_val", "rice_val", "mail_state", "ham_claimed", "ham_spent", "hero_shards", "rec_state", "guild_state", "quest_state", "giftcode_used", "blank_start", "hero_owned", "ky_state", "luan_state", "td_state", "eq_gem", "ev_login", "support_ids", "thandan_val", "tiendan_val", "battle_slow", "hang_state", "tower_state", "lk_state", "bk_state", "dt_state", "tr_state", "hero_exp", "km_prog", "dp_prog", "cp_prog", "lut_prog", "shop_state", "mh_luan_milestones", "mh_recruit_pity", "mh_pve2", "mh4_reports", "mh4_guild_log"]);
const MAX_BYTES=750000;
function validateSave(data){
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.getPrototypeOf(data)!==Object.prototype)throw Error('Invalid save map');
 for(const [k,v] of Object.entries(data)){if(!KEYS.has(k)||typeof v!=='string')throw Error('Invalid save field: '+k);}
 if(Buffer.byteLength(JSON.stringify(data),'utf8')>MAX_BYTES)throw Error('Save too large');
 return data;
}
function nextSave(current,expectedT,ep,actualEp,now,data){
 if(!Number.isSafeInteger(ep)||ep<0||ep!==actualEp)throw Error('epoch');
 if(expectedT!==null&&(!Number.isSafeInteger(expectedT)||expectedT<0))throw Error('version');
 if(current&&(!Number.isSafeInteger(current.t)||(current.ep??0)!==ep))throw Error('version');
 if((current?.t??null)!==expectedT)throw Error('version');
 const t=Math.max(now,(current?.t??0)+1);if(!Number.isSafeInteger(t))throw Error('version');
 return {t,ep,data};
}
module.exports={validateSave,nextSave};
