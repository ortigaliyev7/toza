package uz.toza.app;

import android.app.Notification;

import com.google.androidbrowserhelper.playbilling.digitalgoods.DigitalGoodsRequestHandler;

/** Bildirishnomalar va Google Play obunalari (Digital Goods API) veb-sahifaga uzatiladi. Bildirishnoma kelsa/yopilsa vidjet yangilanadi. */
public class DelegationService extends com.google.androidbrowserhelper.trusted.DelegationService {
    @Override
    public void onCreate() {
        super.onCreate();
        registerExtraCommandHandler(new DigitalGoodsRequestHandler(getApplicationContext()));
    }

    @Override
    public boolean onNotifyNotificationWithChannel(String platformTag, int platformId, Notification notification, String channelName) {
        boolean shown = super.onNotifyNotificationWithChannel(platformTag, platformId, notification, channelName);
        TozaWidget.refresh(getApplicationContext());
        return shown;
    }

    @Override
    public void onCancelNotification(String platformTag, int platformId) {
        super.onCancelNotification(platformTag, platformId);
        TozaWidget.refresh(getApplicationContext());
    }
}
