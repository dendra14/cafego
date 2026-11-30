<?php

namespace App\Models;

use MongoDB\Laravel\Eloquent\Model;

class Order extends Model
{
    protected $connection = 'mongodb';
    protected $collection = 'orders';

    protected $fillable = [
        'order_code', 'customer_name', 'table_number', 'notes', 'items',
        'total_amount', 'status', 'payment_id', 'expires_at', 'paid_at', 'completed_at',
    ];

    protected $casts = [
        'total_amount' => 'integer',
        'expires_at' => 'datetime',
        'paid_at' => 'datetime',
        'completed_at' => 'datetime',
    ];
}