<?php

namespace Tests\Feature;

use Illuminate\Mail\Events\MessageSent;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use MongoDB\BSON\UTCDateTime;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    private function requestResetToken(string $email): string
    {
        $sent = [];
        Event::listen(MessageSent::class, function (MessageSent $e) use (&$sent) {
            $sent[] = $e->message->getTextBody();
        });

        $this->api('POST', '/auth/forgot-password', ['email' => $email])->assertOk();

        $this->assertCount(1, $sent, 'Email reset password harus terkirim');
        preg_match('/token=([A-Za-z0-9]{64})/', $sent[0], $m);

        return $m[1];
    }

    public function test_tc05a_reset_password_dengan_token_valid_200(): void
    {
        $user = $this->makeUser('kasir', ['username' => 'kasir01', 'email' => 'kasir@cafego.test']);
        $token = $this->requestResetToken('kasir@cafego.test');

        // Token disimpan dalam bentuk hash, bukan teks asli
        $stored = DB::connection('mongodb')->getCollection('password_resets')->findOne(['email' => 'kasir@cafego.test']);
        $this->assertSame(hash('sha256', $token), $stored['token_hash']);

        $this->api('POST', '/auth/reset-password', [
            'email' => 'kasir@cafego.test',
            'token' => $token,
            'password' => 'passwordBaru1',
            'password_confirmation' => 'passwordBaru1',
        ])->assertOk();

        $this->api('POST', '/auth/login', ['username' => 'kasir01', 'password' => 'passwordBaru1'])->assertOk();
        $this->api('POST', '/auth/login', ['username' => 'kasir01', 'password' => 'password123'])->assertStatus(401);

        // Token hanya bisa dipakai sekali
        $this->api('POST', '/auth/reset-password', [
            'email' => 'kasir@cafego.test',
            'token' => $token,
            'password' => 'lagiLagi1',
            'password_confirmation' => 'lagiLagi1',
        ])->assertStatus(400);
    }

    public function test_tc05b_token_kedaluwarsa_400(): void
    {
        $this->makeUser('kasir', ['email' => 'kasir@cafego.test']);
        $token = $this->requestResetToken('kasir@cafego.test');

        DB::connection('mongodb')->getCollection('password_resets')->updateMany(
            ['email' => 'kasir@cafego.test'],
            ['$set' => ['expires_at' => new UTCDateTime(now()->subMinute())]]
        );

        $this->api('POST', '/auth/reset-password', [
            'email' => 'kasir@cafego.test',
            'token' => $token,
            'password' => 'passwordBaru1',
            'password_confirmation' => 'passwordBaru1',
        ])->assertStatus(400);
    }

    public function test_email_tidak_terdaftar_tetap_200_tanpa_email(): void
    {
        $sent = 0;
        Event::listen(MessageSent::class, function () use (&$sent) {
            $sent++;
        });

        $this->api('POST', '/auth/forgot-password', ['email' => 'tidakada@cafego.test'])->assertOk();
        $this->assertSame(0, $sent);
    }

    public function test_validasi_reset_password_422(): void
    {
        $this->api('POST', '/auth/reset-password', [
            'email' => 'bukan-email',
            'token' => 'pendek',
            'password' => '123',
            'password_confirmation' => 'beda',
        ])->assertStatus(422)->assertJsonValidationErrors(['email', 'token', 'password']);
    }
}
