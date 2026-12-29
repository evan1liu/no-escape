# Keep DeviceAdminReceiver and BroadcastReceivers referenced in AndroidManifest.xml
-keep public class com.noescape.dpc.NoEscapeDeviceAdminReceiver { *; }
-keep public class com.noescape.dpc.BootReceiver { *; }
-keep public class com.noescape.dpc.SetupReceiver { *; }
-keep public class com.noescape.dpc.SyncAlarmReceiver { *; }
-keep public class com.noescape.dpc.PolicySyncWorker { *; }
