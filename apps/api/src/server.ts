import { app } from './app.js'; import { config } from './config.js'; import { sequelize } from './db.js';

async function start(){
  if(config.NODE_ENV==='test')return;
  try{await sequelize.authenticate(); console.log('MySQL connection ready');}
  catch(error){
    console.error('MySQL connection failed',error);
    if(config.DATABASE_MODE==='required'){process.exitCode=1; return;}
    console.warn('Starting in health-check-only mode; authentication and persistence require MySQL.');
  }
  app.listen(config.API_PORT,'0.0.0.0',()=>console.log(`Pasakay API listening on http://0.0.0.0:${config.API_PORT}`));
}

void start();
