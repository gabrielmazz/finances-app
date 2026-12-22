jest.mock('@react-native-async-storage/async-storage',()=>({getItem:jest.fn(),setItem:jest.fn(),removeItem:jest.fn()}));
jest.mock('expo-router',()=>({useLocalSearchParams:()=>mockRouteParams}));
jest.mock('../application/bankIntentLock',()=>({bankIntentLock:jest.fn()}));
jest.mock('../firebase/client',()=>({getFirebaseClient:()=>({})}));
jest.mock('../firebase/banks',()=>({readBankPage:jest.fn(),readBank:jest.fn()}));
jest.mock('../firebase/movements',()=>({readBankBalanceAtDate:jest.fn(),createBankBalanceAdjustment:jest.fn(),newMovementId:jest.fn()}));
jest.mock('../contexts/BankAccountsContext',()=>({useBankAccounts:()=>mockAccounts}));
jest.mock('../hooks/useSession',()=>({useSession:()=>mockSession}));
jest.mock('../utils/navigation',()=>({APP_ROUTE_PATHS:{},navigateToHomeDashboard:jest.fn(),navigateToRoute:jest.fn()}));
import React,{act} from 'react';
import {createRoot} from 'test-renderer';
import {useBankBalanceAdjustmentForm} from '../hooks/useBankBalanceAdjustmentForm';
import {readBankPage,readBank} from '../firebase/banks';
import {readBankBalanceAtDate} from '../firebase/movements';
import type {BankScope} from '../domain/banks';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
const mockAccounts={scope:null as BankScope|null,canWrite:true,reload:jest.fn(),refreshAfterMovement:jest.fn()};
const mockSession={selfPermissionsLoading:false,context:{kind:'linked'}};
let mockRouteParams:{bankId?:string}={};
let form:ReturnType<typeof useBankBalanceAdjustmentForm>;
function Consumer(){form=useBankBalanceAdjustmentForm();return null;}
const bank={id:'bank',name:'Banco',institutionKey:'nubank',colorHex:null,status:'active',balanceInCents:10000,openingDate:'2025-01-01'};
function workspace(granted:boolean):BankScope{return {kind:'personal',id:'owner:linked',uid:'owner',owners:[{id:'owner',name:'Você',permissions:granted?['balance-adjustment']:[]},{id:'linked',name:'Outro',permissions:[]}]};}
beforeEach(()=>{
jest.clearAllMocks();mockAccounts.scope=workspace(true);mockRouteParams={};
(readBankPage as jest.Mock).mockResolvedValue({banks:[bank],nextCursor:null});
(readBank as jest.Mock).mockResolvedValue(bank);
(readBankBalanceAtDate as jest.Mock).mockResolvedValue({balanceCents:10000,balanceRevision:4});
});
test.each(['bank','owner:bank'])('own bank %s in linked workspace permits a valid adjustment',async bankId=>{
mockRouteParams={bankId};const root=createRoot();
await act(async()=>{root.render(React.createElement(Consumer));});
expect(form.bankId).toBe('bank');expect(form.base).toBe(10000);
await act(async()=>{form.onValueChange('20000');});
expect(form.difference).toBe(10000);expect(form.submitDisabled).toBe(false);
await act(()=>root.unmount());
});
test('revoked self grant keeps adjustments blocked and does not borrow a linked grant',async()=>{
mockAccounts.scope=workspace(false);mockRouteParams={bankId:'bank'};const root=createRoot();
await act(async()=>{root.render(React.createElement(Consumer));});
expect(form.submitDisabled).toBe(true);expect(form.permissionRequired).toBe(true);
expect(readBankBalanceAtDate).not.toHaveBeenCalled();
await act(()=>root.unmount());
});
