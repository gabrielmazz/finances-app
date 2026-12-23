import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { createBank, readBank } from '../../firebase/banks';
import { createCategory } from '../../firebase/categories';
import { saveMandatoryTemplate, readMandatoryTemplate } from '../../firebase/mandatory';
import { createMovement, updateMovement, payCreditPurchase, cancelBankOperation, confirmMandatoryCycle, cancelMandatoryCycle, readMovement, readCreditCardOutstandingByAccount } from '../../firebase/movements';
import type { AccountClient } from '../../firebase/profiles';
const id = (prefix: string) => prefix.padEnd(20,'0');
for(const rules of ['firestore.rules','security/financial-canonical.rules']) test(`NS67 ${rules}: credit purchases, payment and reversal preserve balances`, async () => {
  const env=await initializeTestEnvironment({projectId:'demo-lumus-foundation',firestore:{host:'127.0.0.1',port:8089,rules:readFileSync(rules,'utf8')}});
  try {
    const uid='ns67-credit-'+Date.now(); const db=env.authenticatedContext(uid).firestore();const client={db,auth:{currentUser:{uid}}} as unknown as AccountClient;const scope={kind:'personal' as const,id:uid,uid};
    const bank=id('creditBank'),cat=id('creditCategory'),purchaseId=id('creditPurchase'),payId=id('creditPayment'),template=id('creditTemplate'),mandatoryPay=id('mandatoryPay');
    await createBank(client,scope,bank,{accountType:'checking',name:'Conta crédito',institutionName:'Banco',institutionKey:'outro-banco',colorHex:null,initialBalanceCents:100000,openingDate:'2025-01-01',reason:''});
    await createCategory(client,scope,cat,{name:'Categoria crédito',usageType:'expense',isMandatoryExpense:true,isMandatoryGain:false,showInBothLists:true,iconFamily:null,iconName:null,iconStyle:null});
    const balance=async()=> (await readBank(client,scope,{source:'new',id:bank})).balanceInCents;
    const input={name:'Compra',type:'expense' as const,amountCents:300,accountId:bank,date:'2025-05-20',categoryId:cat,categorySource:'new' as const,explanation:'',paymentFormats:[],paymentMethod:'credit' as const};
    await createMovement(client,scope,purchaseId,input); assert.equal(await balance(),100000);
    assert.deepEqual((await readCreditCardOutstandingByAccount(client,scope))[bank],{amountInCents:300,purchaseCount:1});
    const payment={accountId:bank,amountCents:300,date:'2025-05-21',explanation:''};
    await payCreditPurchase(client,scope,payId,purchaseId,payment);assert.equal(await balance(),99700);
    assert.equal((await readCreditCardOutstandingByAccount(client,scope))[bank],undefined);
    await payCreditPurchase(client,scope,payId,purchaseId,payment);assert.equal(await balance(),99700);
    await assert.rejects(updateMovement(client,scope,await readMovement(client,scope,purchaseId),null),/credit-payment-first/);
    await assertFails(updateDoc(doc(db,'financialContexts',`personal:${uid}`,'bankAccounts',bank),{balanceCents:100000,balanceRevision:3,lastMovementId:payId}));
    await cancelBankOperation(client,scope,payId);assert.equal(await balance(),100000);
    await updateMovement(client,scope,await readMovement(client,scope,purchaseId),null);assert.equal(await balance(),100000);
    await saveMandatoryTemplate(client,scope,template,{type:'expense',name:'Obrigação cartão',valueInCents:400,categoryId:cat,categorySource:'new',description:'',dueDay:20,usesBusinessDays:false,installmentTotal:null,installmentTotalValueInCents:null,installmentStartDate:null,paymentMethod:'credit'},null);
    const recurring=await confirmMandatoryCycle(client,scope,template,{...input,name:'Obrigação cartão',amountCents:400});assert.equal(await balance(),100000);
    await payCreditPurchase(client,scope,mandatoryPay,recurring.id,{...payment,amountCents:400});assert.equal(await balance(),99600);
    const plan=await readMandatoryTemplate(client,scope,template);
    await assert.rejects(cancelMandatoryCycle(client,scope,template,'2025-05',plan.revision),/credit-payment-first/);
    await cancelBankOperation(client,scope,mandatoryPay);assert.equal(await balance(),100000);
    await cancelMandatoryCycle(client,scope,template,'2025-05',(await readMandatoryTemplate(client,scope,template)).revision);assert.equal(await balance(),100000);
    // Two allowed owners can have the same local bank ID. The composed
    // workspace has a colon-delimited ID and must never be queried as a path.
    const other='ns67-linked-other-'+Date.now(), otherDb=env.authenticatedContext(other).firestore();
    const otherClient={db:otherDb,auth:{currentUser:{uid:other}}} as unknown as AccountClient;
    const otherScope={kind:'personal' as const,id:other,uid:other};
    await createBank(otherClient,otherScope,bank,{accountType:'checking',name:'Conta vinculada',institutionName:'Banco',institutionKey:'outro-banco',colorHex:null,initialBalanceCents:20000,openingDate:'2025-01-01',reason:''});
    await createCategory(otherClient,otherScope,cat,{name:'Categoria crédito',usageType:'expense',isMandatoryExpense:false,isMandatoryGain:false,showInBothLists:true,iconFamily:null,iconName:null,iconStyle:null});
    await createMovement(otherClient,otherScope,id('otherCredit'),{...input,amountCents:700});
    await createMovement(client,scope,id('ownCredit'),{...input,amountCents:200});
    const pair=[uid,other].sort(), created=Timestamp.fromMillis(Date.now()-60000), accepted=Timestamp.fromMillis(Date.now()-30000);
    const workspace={...scope,id:uid+':'+other,owners:[{id:uid,name:'Você'},{id:other,name:'Vínculo'}]};
    await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'financialUserLinks',pair.join(':')),{schemaVersion:1,status:'linked',participants:pair,senderId:uid,acceptedBy:other,createdAt:created,acceptedAt:accepted,lastActorId:other,revision:2}));
    assert.deepEqual(await readCreditCardOutstandingByAccount(client,workspace),{
      [uid+':'+bank]:{amountInCents:200,purchaseCount:1},
      [other+':'+bank]:{amountInCents:700,purchaseCount:1}
    });
    await assert.rejects(readCreditCardOutstandingByAccount(client,{...workspace,owners:[workspace.owners[0],{id:'unrelated-person',name:'Não autorizado'}]}));
    const outsider=env.authenticatedContext('credit-outsider').firestore();await assertFails(getDoc(doc(outsider,'financialContexts',`personal:${uid}`,'movements',purchaseId)));
  } finally {await env.cleanup()}
});
