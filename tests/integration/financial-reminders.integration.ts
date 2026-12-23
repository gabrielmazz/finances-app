import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, updateDoc, setDoc, Timestamp } from 'firebase/firestore';
import { createCategory } from '../../firebase/categories';
import { createBank } from '../../firebase/banks';
import { readReminderRelationships, readReminderRelationshipPermissions, setLinkedPermissions, reviewRelationship, commitRelationship, type LinkedRelationship } from '../../firebase/relationships';
import { saveMandatoryTemplate, readMandatoryTemplate, archiveMandatoryTemplate } from '../../firebase/mandatory';
import { confirmMandatoryCycle } from '../../firebase/movements';
import type { AccountClient } from '../../firebase/profiles';

for (const environment of ['local','canonical'] as const) test(environment + ': reminders and direction-specific grant, invalid values, old clients, settlement and revoke', async () => {
  const projectId = environment === 'local' ? 'demo-lumus-foundation' : 'finances-app-e8685';
  const env = await initializeTestEnvironment({projectId, firestore:{host:'127.0.0.1',port:8089,rules:readFileSync(environment === 'local' ? 'firestore.rules':'security/financial-canonical.rules','utf8')}});
  try {
    const owner = 'reminder-owner', guest = 'reminder-guest', stranger = 'reminder-outsider';
    const scope = {kind:'personal' as const,id:owner,uid:owner};
    const client = (uid:string) => ({db:env.authenticatedContext(uid).firestore(),auth:{currentUser:{uid}}}) as unknown as AccountClient;
    const a = client(owner), b = client(guest), c = client(stranger);
    const tag = 'reminderCategory0001', bank = 'reminderBank00000001', template = 'reminderTemplate0001';
    const pair = [owner,guest].sort().join(':');
    const now = Date.now();
    await env.withSecurityRulesDisabled(async ctx => {
      const db=ctx.firestore();
      for (const uid of [owner,guest,stranger]) await setDoc(doc(db,'users',uid),{name:uid});
      await setDoc(doc(db,'financialUserLinks',pair),{schemaVersion:1,participants:[owner,guest].sort(),status:'linked',revision:2,
        senderId:owner,senderName:'Owner',recipientName:'Guest',acceptedBy:guest,lastActorId:guest,inviteId:'reminder-link-id',createdAt:Timestamp.fromMillis(now-30000),acceptedAt:Timestamp.fromMillis(now-10000)});
    });
    await createBank(a,scope,bank,{accountType:'checking',name:'Conta',institutionName:'Banco',institutionKey:'outro-banco',colorHex:null,initialBalanceCents:100000,openingDate:'2026-01-01',reason:''});
    await createCategory(a,scope,tag,{name:'Categoria',usageType:'expense',isMandatoryExpense:true,isMandatoryGain:false,showInBothLists:false,iconFamily:null,iconName:null,iconStyle:null});
    const input = {type:'expense' as const,name:'Teste',valueInCents:1000,categoryId:tag,categorySource:'new' as const,description:'',dueDay:30,usesBusinessDays:false,
      installmentTotal:null,installmentTotalValueInCents:null,installmentStartDate:null};
    const reminder = {reminderEnabled:true,reminderConfigVersion:1 as const,reminderDaysBefore:1 as const,reminderOnDueDate:true,reminderHour:9,reminderMinute:30};
    await saveMandatoryTemplate(a,scope,template,{...input,...reminder},null);
    const ref=doc(a.db,'financialContexts','personal:'+owner,'mandatoryTemplates',template);
    assert.equal((await readMandatoryTemplate(a,scope,template)).reminderHour,9);
    await assertFails(updateDoc(ref,{reminderHour:24,revision:1,updatedAt:serverTimestamp(),updatedBy:owner}));
    // Legacy clients omit reminder properties; an update must preserve the prior config.
    await saveMandatoryTemplate(a,scope,template,{...input,name:'Updated'},0);
    assert.equal((await readMandatoryTemplate(a,scope,template)).reminderEnabled,true);
    await confirmMandatoryCycle(a,scope,template,{type:'expense',name:'Updated',amountCents:1000,categoryId:tag,categorySource:'new',date:'2026-12-22',accountId:bank,explanation:'',paymentFormats:[]});
    assert.equal((await readMandatoryTemplate(a,scope,template)).reminderEnabled,true);
    assert.deepEqual(await readReminderRelationships(b,guest),[]);
    const relationship: LinkedRelationship={id:guest,name:'Guest',inviteId:'reminder-link-id',permissions:[],grantedPermissions:[]};
    await setLinkedPermissions(a,owner,relationship,['expense-reminder']);
    assert.deepEqual(await readReminderRelationshipPermissions(b,guest,owner),['expense-reminder']);
    assert.deepEqual(await readReminderRelationships(b,guest),[{id:owner,permissions:['expense-reminder']}]);
    assert.deepEqual(await readReminderRelationshipPermissions(a,owner,guest),[]);
    await assertFails(updateDoc(doc(b.db,ref.path),{reminderMinute:12,revision:3,updatedAt:serverTimestamp(),updatedBy:guest}));
    await assertFails(getDoc(doc(c.db,ref.path)));
    await assertFails(updateDoc(doc(b.db,'financialUserLinks',pair),{permissionsFromSecond:['gain-reminder']}));
    await setLinkedPermissions(a,owner,{...relationship,grantedPermissions:['expense-reminder']},[]);
    assert.deepEqual(await readReminderRelationshipPermissions(b,guest,owner),[]);
    await archiveMandatoryTemplate(a,scope,await readMandatoryTemplate(a,scope,template));
    assert.equal((await readMandatoryTemplate(a,scope,template)).isActive,false);
  } finally {await env.cleanup();}
});
