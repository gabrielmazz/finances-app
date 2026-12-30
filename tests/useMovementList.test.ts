import React, { act } from 'react';
import { createRoot } from 'test-renderer';
import { cancelMandatoryCycle, readMovementTimeline } from '../firebase/movements';
import { readMandatoryTemplate } from '../firebase/mandatory';
import { useMovementList } from '../hooks/useMovementList';
import { isIncomeOrExpenseTotal } from '../domain/movements';

jest.mock('../contexts/BankAccountsContext', () => ({ useBankAccounts: () => mockAccounts }));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('../hooks/useCategoryRevision', () => ({ useCategoryRevision: () => 0 }));
jest.mock('../firebase/client', () => ({ getFirebaseClient: () => ({}) }));
jest.mock('../firebase/movements', () => ({ readMovementTimeline: jest.fn(), cancelMandatoryCycle: jest.fn() }));
jest.mock('../firebase/mandatory', () => ({ readMandatoryTemplate: jest.fn() }));
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const mockAccounts = { scope: {kind:'personal',uid:'owner',id:'owner'}, canWrite:true, ledgerRevision:0, reload:jest.fn(), invalidateMandatoryTemplates:jest.fn(), refreshAfterMovement:jest.fn(), mandatoryRevision:0 };
const read = readMovementTimeline as jest.Mock;
const records = Array.from({length: 25}, (_, i) => ({ id: 'movement-'+i, storageSource:'new', type: i < 20 ? 'expense' : 'gain', valueInCents: i < 20 ? 100 : 200 }));
const cursor = { streams: [{ after: 'page-one' }] };
const result = (items: unknown[], next: unknown = null) => ({items, cursor:next, issues:0, cashIncomplete:false});
let current: ReturnType<typeof useMovementList>;
function Screen({bank='bank'}:{bank?:string}) {current=useMovementList(bank,'01/12/2026','31/12/2026',true);return null;}
beforeEach(() => read.mockReset());

test('calculates totals from every page without scrolling, but renders in local batches', async () => {
  read.mockResolvedValueOnce(result(records.slice(0,20),cursor)).mockResolvedValueOnce(result(records.slice(20)));
  const renderer=createRoot();
  await act(async()=>renderer.render(React.createElement(Screen)));
  expect(read).toHaveBeenCalledTimes(2);
  expect(read.mock.calls[1][5]).toEqual(cursor);
  expect(current.items).toHaveLength(25);
  expect(current.items.filter(x=>x.type==='expense'&&isIncomeOrExpenseTotal(x)).reduce((s,x)=>s+x.valueInCents,0)).toBe(2000);
  expect(current.items.filter(x=>x.type==='gain'&&isIncomeOrExpenseTotal(x)).reduce((s,x)=>s+x.valueInCents,0)).toBe(1000);
  expect(current.loading).toBe(false);
  expect(current.displayLimit).toBe(20);
  await act(async()=>current.loadMore());
  expect(current.displayLimit).toBe(25);
  expect(read).toHaveBeenCalledTimes(2);
  await act(async()=>renderer.unmount());
});

test('does not publish a partial total or overwrite a different bank after a slow page',async()=>{
  let finish!: (x: unknown)=>void;
  const pending = new Promise(resolve=>{finish=resolve});
  read.mockResolvedValueOnce(result(records.slice(0,20),cursor)).mockReturnValueOnce(pending)
    .mockResolvedValueOnce(result([{...records[24],id:'new-bank'}]));
  const renderer=createRoot();
  await act(async()=>renderer.render(React.createElement(Screen,{bank:'old'})));
  expect(current.loading).toBe(true); expect(current.items).toEqual([]);
  await act(async()=>renderer.render(React.createElement(Screen,{bank:'new'})));
  expect(current.items.map(x=>x.id)).toEqual(['new-bank']);
  await act(async()=>finish(result(records.slice(20))));
  expect(current.items.map(x=>x.id)).toEqual(['new-bank']);
  await act(async()=>renderer.unmount());
});

test('a failed second page does not present the first page as a complete total',async()=>{
  read.mockResolvedValueOnce(result(records.slice(0,20),cursor)).mockRejectedValueOnce(new Error('network failure'));
  const renderer=createRoot();
  await act(async()=>renderer.render(React.createElement(Screen)));
  expect(current.error).not.toBeNull();
  expect(current.items).toEqual([]);
  await act(async()=>renderer.unmount());
});

test('mandatory reversal is available only for the latest movement, even in the same cycle; uses the exact reviewed revision', async () => {
  const renderer=createRoot();
  read.mockResolvedValue(result([]));
  const first={id:'plan-2026-12',name:'Seguro',type:'expense' as const,storageSource:'new' as const,date:new Date(),valueInCents:200,recurringTemplateId:'plan'};
  const second={...first,id:'plan-2026-12-a2',valueInCents:150};
  const template={id:'plan',type:'expense',isActive:true,lastCycle:'2026-12',lastMovementDate:'2026-12-30',lastMovementId:second.id,lastInstallments:1,lastCycleInstallments:2,revision:2};
  (readMandatoryTemplate as jest.Mock).mockResolvedValue(template);
  await act(async()=>renderer.render(React.createElement(Screen)));
  expect(current.canReverseMandatory(second)).toBe(false);
  await act(async()=>{await current.loadMandatoryDetails(first);await current.loadMandatoryDetails(second);});
  expect(current.canReverseMandatory(first)).toBe(false);
  expect(current.canReverseMandatory(second)).toBe(true);
  expect(current.canReverseMandatory({...second,creditPaymentStatus:'paid'})).toBe(false);
  expect(current.canReverseMandatory({...second,historical:true})).toBe(false);
  await expect(current.cancel(first)).rejects.toThrow('mandatory/conflict');
  await act(async()=>current.cancel(second));
  expect(cancelMandatoryCycle).toHaveBeenCalledWith({},mockAccounts.scope,'plan','2026-12',2,second.id);
  expect(mockAccounts.invalidateMandatoryTemplates).toHaveBeenCalledWith(mockAccounts.scope);
  await act(async()=>renderer.unmount());
});
