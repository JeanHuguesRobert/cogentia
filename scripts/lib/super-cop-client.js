/** Transport only. The root broker consumes a canonical COP execution reservation. */
import net from 'node:net';
import {trustedAccountingSocket,settleBrokerObservation} from '../super/principal-issuer-client.mjs';
export function createSuperCopClient({socket='/run/cogentia-super/broker.sock'}={}){
  return {
    invoke({command,timeout_ms,actor,principal,mandate,target,provider,reservation_id}={}){
      if(!reservation_id||!actor||!principal||!mandate||!target||!provider||typeof command!=='string')
        throw Object.assign(new Error('cop_reservation_required'),{error_class:'reservation_missing'});
      return new Promise((resolve,reject)=>{
        const wasTrusted=trustedAccountingSocket(socket);
        const conn=net.createConnection(socket);
        let response='',done=false;
        function finish(error,value){if(done)return;done=true;conn.destroy();error?reject(error):resolve(value);}
        conn.setTimeout((timeout_ms??120000)+10000,()=>finish(new Error('broker_timeout')));
        conn.on('connect',()=>conn.write(JSON.stringify({op:'run',execution_mode:'super',
          reservation_id,actor,principal,mandate,target,provider,script:command,timeout_ms:timeout_ms??120000})+'\n'));
        conn.on('data',chunk=>{
          response+=chunk.toString('utf8');
          if(response.length>600000)return finish(new Error('broker_response_too_large'));
          const idx=response.indexOf('\n');
          if(idx<0)return;
          try{const result=JSON.parse(response.slice(0,idx));
            if(typeof result.ok!=='boolean')throw new Error('invalid_broker_receipt');
            if(result.cop_receipt?.phase==='ROOT_RECEIPT_OBSERVED'){
              result.cop_settlement=settleBrokerObservation(result.cop_receipt,{socket,wasTrusted,reservation_id});
            }
            finish(null,result);
          }catch(e){finish(e);}
        });
        conn.on('error',e=>finish(e));
        conn.on('end',()=>{if(!done)finish(new Error('broker_receipt_missing'));});
      });
    }
  };
}
