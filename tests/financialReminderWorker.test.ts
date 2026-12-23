import type { MandatoryTemplate } from '../domain/mandatory';
import { setFinancialRemindersEnabled, refreshFinancialReminders, stopFinancialReminders } from '../application/notifications/financialReminders.native';
const mockStorage = new Map<string,string>();
const mockScheduled = new Map<string, any>();
const mockNativeSchedule=jest.fn(async item=>{if(item.trigger?.date)mockScheduled.set(item.identifier,item);return item.identifier;});
const mockCancel=jest.fn(async id=>{mockScheduled.delete(id);});
const mockGetPermissions=jest.fn(async()=>({granted:true}));
const mockRequestPermissions=jest.fn(async()=>({granted:true}));
const mockRegistered=jest.fn(async()=>false);
const mockGrant=jest.fn(async()=>['expense-reminder']);
const mockLinks=jest.fn(async()=>[{id:'other',permissions:['expense-reminder']}]);
const mockCurrent={uid:'owner'};
const mockRead=jest.fn();
const mockReadFresh=jest.fn();
jest.mock('react-native',()=>({Platform:{OS:'android'}}));
jest.mock('@react-native-async-storage/async-storage',()=>({
 getItem:async(key:string)=>mockStorage.get(key)??null,setItem:async(key:string,val:string)=>{mockStorage.set(key,val)},removeItem:async(key:string)=>{mockStorage.delete(key)}
}));
jest.mock('expo-notifications',()=>({
 getPermissionsAsync:()=>mockGetPermissions(),requestPermissionsAsync:()=>mockRequestPermissions(),setNotificationHandler:jest.fn(),setNotificationChannelAsync:jest.fn(),
 AndroidImportance:{DEFAULT:3},AndroidNotificationVisibility:{SECRET:3},SchedulableTriggerInputTypes:{DATE:'date'},
 getAllScheduledNotificationsAsync:async()=>Array.from(mockScheduled.values()),scheduleNotificationAsync:(item:any)=>mockNativeSchedule(item),cancelScheduledNotificationAsync:(id:string)=>mockCancel(id),
 getPresentedNotificationsAsync:async()=>[],dismissNotificationAsync:jest.fn()
}));
jest.mock('expo-background-task',()=>({getStatusAsync:async()=>2,BackgroundTaskStatus:{Available:2},BackgroundTaskResult:{Success:1,Failed:2},registerTaskAsync:jest.fn(),unregisterTaskAsync:jest.fn()}));
jest.mock('expo-task-manager',()=>({defineTask:jest.fn(),isTaskRegisteredAsync:()=>mockRegistered()}));
jest.mock('../firebase/client',()=>({getFirebaseClient:()=>({auth:{currentUser:mockCurrent}})}));
jest.mock('../firebase/mandatory',()=>({readMandatoryList:(...args:any[])=>mockRead(...args),readMandatoryTemplate:(...args:any[])=>mockReadFresh(...args)}));
jest.mock('../firebase/relationships',()=>({readReminderRelationships:()=>mockLinks(),readReminderRelationshipPermissions:()=>mockGrant()}));

const template:MandatoryTemplate={id:'item',type:'expense',name:'SEGREDO',description:'',valueInCents:99999,categoryId:'tag',categorySource:'new',dueDay:28,usesBusinessDays:false,installmentTotal:null,installmentTotalValueInCents:null,installmentStartDate:null,
 revision:0,isActive:true,installmentsCompleted:0,lastCycle:null,lastMovementDate:null,lastAmountCents:null,lastInstallments:0,
 reminderEnabled:true,reminderConfigVersion:1,reminderDaysBefore:2,reminderOnDueDate:true,reminderHour:9,reminderMinute:30};

beforeEach(()=>{
 jest.useFakeTimers().setSystemTime(new Date('2027-02-26T12:45:00Z'));mockStorage.clear();mockScheduled.clear();mockNativeSchedule.mockClear();mockCancel.mockClear();
 mockGetPermissions.mockResolvedValue({granted:true});mockRequestPermissions.mockResolvedValue({granted:true});mockGrant.mockResolvedValue(['expense-reminder']);mockReadFresh.mockResolvedValue(template);
 mockRead.mockImplementation(async (_client,scope,type)=>type==='gain'?[]:[{...template,...(scope.id==='owner'?{id:'own'}:{})}]);
});
afterEach(()=>jest.useRealTimers());
test('local upcoming alert and verified linked due alert are private, deduplicated and canceled on disable',async()=>{
 await setFinancialRemindersEnabled('owner',true);
 expect(mockNativeSchedule).toHaveBeenCalledTimes(2);
 expect(mockNativeSchedule.mock.calls[0][0].trigger.date).toEqual(new Date('2027-02-28T12:30:00Z'));
 expect(mockNativeSchedule.mock.calls[1][0].trigger).toEqual({channelId:'lumus-financial-reminders'});
 expect(JSON.stringify(mockNativeSchedule.mock.calls)).not.toContain('SEGREDO');
 expect(JSON.stringify(mockNativeSchedule.mock.calls)).not.toContain('99999');
 await refreshFinancialReminders('owner');expect(mockNativeSchedule).toHaveBeenCalledTimes(2);
 await stopFinancialReminders('owner');expect(mockScheduled.size).toBe(0);
});
test('grant revoked before delivery does not send; a denied Android permission never schedules',async()=>{
 mockGrant.mockResolvedValueOnce([]);
 await setFinancialRemindersEnabled('owner',true);expect(mockNativeSchedule).toHaveBeenCalledTimes(1);
 await stopFinancialReminders('owner');mockNativeSchedule.mockClear();
 mockGetPermissions.mockResolvedValue({granted:false});mockRequestPermissions.mockResolvedValue({granted:false});
 await expect(setFinancialRemindersEnabled('owner',true)).rejects.toThrow('Permita');
 expect(mockNativeSchedule).not.toHaveBeenCalled();
});
