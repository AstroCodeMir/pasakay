import {sequelize} from './db.js'; import {up,down} from './migrations/001-create-auth-tables.js';
const name='001-create-auth-tables'; const command=process.argv[2]||'status';
async function main(){
  try{
    await sequelize.authenticate();
    await sequelize.query('CREATE TABLE IF NOT EXISTS `SequelizeMeta` (`name` VARCHAR(255) NOT NULL PRIMARY KEY)');
    const [rows]=await sequelize.query('SELECT name FROM `SequelizeMeta` ORDER BY name');
    const applied=(rows as Array<{name:string}>).map(row=>row.name);
    if(command==='status'){console.log(JSON.stringify({applied,pending:applied.includes(name)?[]:[name]}));return;}
    if(command==='up'&&!applied.includes(name)){await sequelize.transaction(async transaction=>{await up(sequelize.getQueryInterface());await sequelize.query('INSERT INTO `SequelizeMeta` (`name`) VALUES (?)',{replacements:[name],transaction});});console.log(`Applied ${name}`);return;}
    if(command==='down'&&applied.includes(name)){await sequelize.transaction(async transaction=>{await down(sequelize.getQueryInterface());await sequelize.query('DELETE FROM `SequelizeMeta` WHERE name = ?',{replacements:[name],transaction});});console.log(`Reverted ${name}`);return;}
    if(!['up','down','status'].includes(command))throw new Error('Use up, down, or status');
  }finally{await sequelize.close();}
}
main().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1;});
